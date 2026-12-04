// hooks.server.ts — the boot + gate seam for the whole app.
//
// Runs on every request:
//   - /healthz and /v1/* boot the data layer once (Drizzle migrations on the
//     first request — the old api container's boot step, idempotent — and
//     better-auth construction, whose secret validation throws here when
//     AUTH_SECRET is missing).
//   - after the data layer is up, the in-process background (src/lib/jobs.ts)
//     starts once: the ~60s scheduler (sla/hold/outbox/webhook sweeps) + the
//     IMAP ear. The `building` guard keeps vite builds (which evaluate
//     server modules) from starting it — same class as the lazy better-auth
//     boot.
//   - /v1/* then runs the api gate (MFA-on-first-login + bearer API key,
//     the ported pair of old apps/api preHandler hooks).
import { building } from '$app/environment';
import type { RequestEvent } from '@sveltejs/kit';

import { getAuth } from '$lib/auth';
import { runMigrations } from '$lib/db/migrate';
import { startBackground } from '$lib/jobs';
import { apiGate } from '$lib/middleware';

let migrationsPromise: Promise<void> | null = null;

function ensureMigrations(): Promise<void> {
	// The old api container ran Drizzle migrations on boot before listening;
	// the SvelteKit boot seam is the first request (the migrator is a
	// watermark and skips applied entries).
	if (!migrationsPromise) {
		migrationsPromise = runMigrations().catch((error: unknown) => {
			migrationsPromise = null;
			throw error;
		});
	}
	return migrationsPromise;
}

export const handle = async ({
	event,
	resolve
}: {
	event: RequestEvent;
	resolve: (event: RequestEvent) => Promise<Response>;
}) => {
	const path = event.url.pathname;
	if (path === '/healthz' || path.startsWith('/v1/')) {
		await ensureMigrations();
		getAuth();
		if (!building) startBackground();
	}
	if (path.startsWith('/v1/')) {
		const blocked = await apiGate(event);
		if (blocked) return blocked;
	}
	return resolve(event);
};
