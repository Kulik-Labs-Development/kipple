// jobs.ts — the in-process replacement for the old worker process.
//
// The old apps/worker was a separate BullMQ process driving four queues
// (email-outbox, webhooks-deliver, sla tick, hold tick) plus an IMAP IDLE
// ingest loop. All of it now runs inside the app, started from
// hooks.server.ts (guarded by `building` so vite builds never start it):
//
//   - a ~60s scheduler calling the four job functions directly (runTick),
//     and
//   - the IMAP ear: connect, catch-up scan of unread mail, live `exists`
//     pickup — each raw message fed straight into processInboundMessage.
//
// The DB is the source of truth everywhere: outbox/delivery rows carry
// attempts/nextTryAt, so a missed tick or a crash self-heals on the next
// sweep, and the ingest's message_id unique is the idempotency key (mail
// stays unread until the core acks, so a missed scan is re-picked).
//
// Tests call the job functions directly (runTick, processDueOutbox, ...) —
// there is no HTTP face and no waiting involved.
import { and, eq, isNull, lte, or } from 'drizzle-orm';
import pino from 'pino';

import { db } from '$lib/db';
import { emailOutbox, webhookDeliveries } from '$lib/db/schema';
import { loadImapSettings, processOutboxJob } from '$lib/email';
import { tickHolds } from '$lib/holds';
import { processInboundMessage } from '$lib/ingest';
import { createImapClient, parseEmail } from '$lib/mail';
import { tickSla } from '$lib/sla';
import { processWebhookDelivery } from '$lib/webhooks';

const log = pino({ name: 'jobs' });

const TICK_MS = 60_000;
const DUE_SWEEP_LIMIT = 20;
const INGEST_SCAN_LIMIT = 100;
const NOT_CONFIGURED_POLL_MS = 30_000;
const INITIAL_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 300_000;

// ---------------------------------------------------------------------
// The four cron jobs. Each is one idempotent sweep; the DB rows carry the
// retry state, so re-running a sweep is always safe.

/** Deliver every due email_outbox row (queued + due). */
export async function processDueOutbox(now: Date = new Date()): Promise<number> {
	const rows = await db
		.select({ id: emailOutbox.id })
		.from(emailOutbox)
		.where(
			and(
				eq(emailOutbox.status, 'queued'),
				or(isNull(emailOutbox.nextTryAt), lte(emailOutbox.nextTryAt, now))
			)
		)
		.limit(DUE_SWEEP_LIMIT);
	for (const row of rows) {
		try {
			await processOutboxJob(row.id);
		} catch (error) {
			log.error(
				{ outboxId: row.id, err: error instanceof Error ? error.message : error },
				'outbox row failed'
			);
		}
	}
	return rows.length;
}

/** Deliver every due webhook_deliveries row (queued + due). */
export async function processDueWebhookDeliveries(now: Date = new Date()): Promise<number> {
	const rows = await db
		.select({ id: webhookDeliveries.id })
		.from(webhookDeliveries)
		.where(
			and(
				eq(webhookDeliveries.status, 'queued'),
				or(isNull(webhookDeliveries.nextTryAt), lte(webhookDeliveries.nextTryAt, now))
			)
		)
		.limit(DUE_SWEEP_LIMIT);
	for (const row of rows) {
		try {
			await processWebhookDelivery(row.id);
		} catch (error) {
			log.error(
				{ deliveryId: row.id, err: error instanceof Error ? error.message : error },
				'webhook delivery failed'
			);
		}
	}
	return rows.length;
}

// One scheduler tick: SLA, holds, outbox, webhooks. Each leg is isolated —
// a failure in one never blocks the others (the next tick retries).
export async function runTick(now: Date = new Date()): Promise<void> {
	const t = (name: string, run: () => Promise<unknown>) =>
		run().catch((error) => {
			log.error({ job: name, err: error instanceof Error ? error.message : error }, 'job failed');
		});
	await t('sla', () => tickSla(now));
	await t('holds', () => tickHolds(now));
	await t('outbox', () => processDueOutbox(now));
	await t('webhooks', () => processDueWebhookDeliveries(now));
}

// ---------------------------------------------------------------------
// The IMAP ear. Same shape as the old worker loop (connect + catch-up scan
// + live exists pickup), minus the process boundary: new raw mail goes
// straight into processInboundMessage.

async function sleep(ms: number): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runImapEar(): Promise<void> {
	let backoff = INITIAL_BACKOFF_MS;
	for (;;) {
		let settings = null;
		try {
			settings = await loadImapSettings();
		} catch (error) {
			log.warn(
				{ err: error instanceof Error ? error.message : error },
				'failed to load imap settings'
			);
		}
		if (!settings) {
			await sleep(NOT_CONFIGURED_POLL_MS);
			continue;
		}
		try {
			await connectAndIdle(settings);
			backoff = INITIAL_BACKOFF_MS;
		} catch (error) {
			log.error(
				{ err: error instanceof Error ? error.message : error },
				'ingest connection failed'
			);
			await sleep(backoff);
			backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
		}
	}
}

async function connectAndIdle(
	settings: NonNullable<Awaited<ReturnType<typeof loadImapSettings>>>
): Promise<void> {
	const client = createImapClient(settings);
	await client.connect();
	const mailbox = await client.mailboxOpen(settings.mailbox, { readOnly: true });
	log.info({ mailbox: mailbox.path, messages: mailbox.exists }, 'ingest mailbox open');

	// Mail stays UNREAD until the core acks: the Message-ID dedupe makes a
	// rescan safe, and a missed scan is picked up on the next connect.
	const processSource = async (seq: number): Promise<void> => {
		try {
			const fetched = await client.fetchAll(seq, { source: true });
			const source = fetched.find((message) => message.source)?.source;
			if (!source) return;
			const email = await parseEmail(source);
			const result = await processInboundMessage(email);
			log.info({ seq, ...result }, 'inbound message handled');
		} catch (error) {
			log.error(
				{ seq, err: error instanceof Error ? error.message : error },
				'inbound message failed'
			);
		}
	};

	const unread = await client.search({ seen: false });
	if (unread) {
		log.info({ count: unread.length }, 'ingest catch-up scan');
		for (const seq of unread.slice(-INGEST_SCAN_LIMIT)) await processSource(seq);
	}

	// Live: EXISTS updates carry the previous count, so new messages are
	// prevCount+1..count. IMAPFlow re-issues IDLE automatically.
	client.on('exists', (data) => {
		for (let seq = data.prevCount + 1; seq <= data.count; seq++) {
			void processSource(seq);
		}
	});
	client.on('error', (error) => log.error({ err: error.message }, 'ingest client error'));

	await client.idle();
	await new Promise<void>((resolve) => client.once('close', () => resolve()));
	log.warn('ingest connection closed; reconnecting');
}

// ---------------------------------------------------------------------
// Boot seam: started once from hooks.server.ts (after migrations), never
// from tests or builds.

let started = false;

export function startBackground(): void {
	if (started) return;
	started = true;
	// The first tick waits a beat so boot-time DB access (migrations, the
	// first request) settles; the DB self-heals anything it missed.
	setTimeout(() => {
		void (async () => {
			for (;;) {
				await runTick();
				await sleep(TICK_MS);
			}
		})();
	}, 5_000).unref?.();
	void runImapEar();
	log.info('background jobs started: sla/hold/outbox/webhook tick (60s) + imap ear');
}
