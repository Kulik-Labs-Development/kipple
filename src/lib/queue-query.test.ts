import { buildApp } from './compat/inject';
import { db } from './db';
import { runMigrations } from './db/migrate';
import {
	accounts,
	audit,
	clients,
	contactClients,
	contacts,
	settings,
	tickets,
	updates,
	users
} from './db/schema';
import { registerApiRoutes } from './registerApiRoutes';
import { hashPassword } from 'better-auth/crypto';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// The queue frame reads the ticket list through the /v1/tickets query
// filters (status + clientId + q + assignedTo). Those filters are
// pre-existing endpoints, but the frame is the new client for them —
// so the client-scoping contract for the exact queries the frame
// issues is pinned here (the house rule: client-scoping tests for
// query-touching features).

type App = Awaited<ReturnType<typeof buildApp>>;

const owner = {
	instanceName: 'Kulik Labs IT',
	ownerName: 'Max Kulik',
	ownerEmail: 'max@kuliklabs.dev',
	password: 'correct-horse-battery'
};

function cookiesFrom(res: { headers: Record<string, unknown> }): string {
	const raw = res.headers['set-cookie'];
	const list = Array.isArray(raw) ? raw : [raw];
	return list
		.filter(Boolean)
		.map((cookie) => String(cookie).split(';')[0])
		.join('; ');
}

async function wipe() {
	await db.delete(updates);
	await db.delete(tickets);
	await db.delete(contactClients);
	await db.delete(contacts);
	await db.delete(clients);
	await db.delete(audit);
	await db.delete(users);
	await db.delete(settings);
}

describe('queue query scoping (the frame's /v1/tickets filters)', () => {
	let app: App;
	let staffCookie: string;
	let contactCookie: string;
	let staffId: string;
	let clientA: string;
	let clientB: string;
	let contactRecordId: string;
	let ticketA: string;
	let ticketB: string;

	beforeAll(async () => {
		await runMigrations();
		await wipe();
		app = await buildApp(registerApiRoutes);

		const setup = await app.inject({ method: 'POST', url: '/v1/setup', payload: owner });
		expect(setup.statusCode).toBe(200);
		const login = await app.inject({
			method: 'POST',
			url: '/v1/auth/sign-in/email',
			payload: { email: owner.ownerEmail, password: owner.password }
		});
		expect(login.statusCode).toBe(200);
		staffCookie = cookiesFrom(login);

		const me = await app.inject({
			method: 'GET',
			url: '/v1/me',
			headers: { cookie: staffCookie }
		});
		expect(me.statusCode).toBe(200);
		staffId = me.json().user.id;

		const resA = await app.inject({
			method: 'POST',
			url: '/v1/clients',
			headers: { cookie: staffCookie },
			payload: { name: 'Acme Corp', domain: 'acme.test' }
		});
		expect(resA.statusCode).toBe(201);
		clientA = resA.json().id;
		const resB = await app.inject({
			method: 'POST',
			url: '/v1/clients',
			headers: { cookie: staffCookie },
			payload: { name: 'Globex' }
		});
		expect(resB.statusCode).toBe(201);
		clientB = resB.json().id;

		const contactRes = await app.inject({
			method: 'POST',
			url: `/v1/clients/${clientA}/contacts`,
			headers: { cookie: staffCookie },
			payload: { name: 'Ada Client', email: 'ada@acme.test' }
		});
		expect(contactRes.statusCode).toBe(201);
		contactRecordId = contactRes.json().id;

		const contactUserId = randomUUID();
		await db.insert(users).values({
			id: contactUserId,
			name: 'Ada Client',
			email: 'ada@acme.test',
			role: 'contact',
			contactId: contactRecordId
		});
		// better-auth signs session tokens, so a hand-inserted session row
		// is rejected; give the contact a credential account and sign in
		// for real (same fixture shape as the domain suite).
		await db.insert(accounts).values({
			id: randomUUID(),
			providerId: 'credential',
			issuer: 'local:credential',
			accountId: contactUserId,
			userId: contactUserId,
			password: await hashPassword('ada-contact-pass')
		});
		const contactLogin = await app.inject({
			method: 'POST',
			url: '/v1/auth/sign-in/email',
			payload: { email: 'ada@acme.test', password: 'ada-contact-pass' }
		});
		expect(contactLogin.statusCode).toBe(200);
		contactCookie = cookiesFrom(contactLogin);

		// ticketA: on the contact's client, subject matches "printer"
		const ta = await app.inject({
			method: 'POST',
			url: '/v1/tickets',
			headers: { cookie: contactCookie },
			payload: { clientId: clientA, subject: 'Printer is on fire' }
		});
		expect(ta.statusCode).toBe(201);
		ticketA = ta.json().id;
		// ticketB: on the foreign client, same subject (the q-filter
		// decoy), assigned to staff
		const tb = await app.inject({
			method: 'POST',
			url: '/v1/tickets',
			headers: { cookie: staffCookie },
			payload: { clientId: clientB, subject: 'Printer needs toner' }
		});
		expect(tb.statusCode).toBe(201);
		ticketB = tb.json().id;
		const assign = await app.inject({
			method: 'PATCH',
			url: `/v1/tickets/${ticketB}`,
			headers: { cookie: staffCookie },
			payload: { assignedTo: staffId }
		});
		expect(assign.statusCode).toBe(200);
	});

	afterAll(async () => {
		await wipe();
	});

	it('staff: the frame query (status + clientId + q) ANDs the filters', async () => {
		const res = await app.inject({
			method: 'GET',
			url: `/v1/tickets?status=open&clientId=${clientA}&q=printer`,
			headers: { cookie: staffCookie }
		});
		expect(res.statusCode).toBe(200);
		expect(res.json().map((t: { id: string }) => t.id)).toEqual([ticketA]);
	});

	it('contact: a clientId filter for a foreign client returns nothing (scope wins)', async () => {
		// the frame's client rows only ever list the contact's own
		// clients, but the guard is pinned regardless: a crafted query
		// for another client leaks nothing
		const res = await app.inject({
			method: 'GET',
			url: `/v1/tickets?status=open&clientId=${clientB}&q=printer`,
			headers: { cookie: contactCookie }
		});
		expect(res.statusCode).toBe(200);
		expect(res.json()).toEqual([]);
	});

	it('contact: the q filter narrows within the own client only', async () => {
		const res = await app.inject({
			method: 'GET',
			url: '/v1/tickets?q=printer',
			headers: { cookie: contactCookie }
		});
		expect(res.statusCode).toBe(200);
		// the identical subject on the foreign client is invisible
		expect(res.json().map((t: { id: string }) => t.id)).toEqual([ticketA]);
	});

	it('contact: deleted tickets stay out of the list, even with a status filter', async () => {
		// ticketA is still open here; a dedicated deleted ticket is
		// created and soft-deleted, then both queries are checked
		const extra = await app.inject({
			method: 'POST',
			url: '/v1/tickets',
			headers: { cookie: contactCookie },
			payload: { clientId: clientA, subject: 'Short-lived ticket' }
		});
		expect(extra.statusCode).toBe(201);
		const extraId = extra.json().id;
		const del = await app.inject({
			method: 'DELETE',
			url: `/v1/tickets/${extraId}`,
			headers: { cookie: staffCookie }
		});
		expect(del.statusCode).toBe(204);

		const all = await app.inject({
			method: 'GET',
			url: '/v1/tickets',
			headers: { cookie: contactCookie }
		});
		expect(all.json().map((t: { id: string }) => t.id)).toEqual([ticketA]);

		const byStatus = await app.inject({
			method: 'GET',
			url: '/v1/tickets?status=deleted',
			headers: { cookie: contactCookie }
		});
		expect(byStatus.json()).toEqual([]);
	});

	it('staff: the assignedTo filter narrows to the assignee', async () => {
		const res = await app.inject({
			method: 'GET',
			url: `/v1/tickets?assignedTo=${staffId}`,
			headers: { cookie: staffCookie }
		});
		expect(res.statusCode).toBe(200);
		expect(res.json().map((t: { id: string }) => t.id)).toEqual([ticketB]);
	});

	it('contact: the staff-only list filters never surface staff data', async () => {
		// the frame shows the assignee strip from /v1/users (staff
		// only) + the SLA flag from /v1/sla/config (staff only): the
		// contact session is rejected by both, never handed rows
		const staffList = await app.inject({
			method: 'GET',
			url: '/v1/users',
			headers: { cookie: contactCookie }
		});
		expect(staffList.statusCode).toBe(403);

		const sla = await app.inject({
			method: 'GET',
			url: '/v1/sla/config',
			headers: { cookie: contactCookie }
		});
		expect(sla.statusCode).toBe(403);
	});
});
