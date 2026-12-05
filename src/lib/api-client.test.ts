import { ApiError, type Fetcher, makeApi } from './api-client';
import { describe, expect, it } from 'vitest';

interface Call {
	path: string;
	init?: RequestInit;
}

function fetcherOf(
	responses: Array<{ status?: number; body?: string; headers?: Record<string, string> }>
): {
	fetcher: Fetcher;
	calls: Call[];
} {
	const calls: Call[] = [];
	const fetcher: Fetcher = (path, init) => {
		calls.push({ path, init });
		const next = responses[Math.min(calls.length - 1, responses.length - 1)];
		return Promise.resolve(
			new Response(next.body ?? '', {
				status: next.status ?? 200,
				headers: next.headers ?? { 'content-type': 'application/json' }
			})
		);
	};
	return { fetcher, calls };
}

describe('api-client (the /v1 dogfood glue)', () => {
	it('me() returns the payload on 200', async () => {
		const me = { user: { id: 'u1', name: 'Max', email: 'm@k.dev', role: 'superuser' } };
		const { fetcher } = fetcherOf([{ body: JSON.stringify(me) }]);
		await expect(makeApi(fetcher).me()).resolves.toEqual(me);
	});

	it('me() maps 401 to null (unauthenticated is not an error)', async () => {
		const { fetcher } = fetcherOf([
			{ status: 401, body: JSON.stringify({ error: 'unauthorized' }) }
		]);
		await expect(makeApi(fetcher).me()).resolves.toBeNull();
	});

	it('me() throws ApiError on 500', async () => {
		const { fetcher } = fetcherOf([{ status: 500, body: JSON.stringify({ error: 'internal' }) }]);
		await expect(makeApi(fetcher).me()).rejects.toBeInstanceOf(ApiError);
	});

	it('tickets() only appends the status filter when set', async () => {
		const { fetcher, calls } = fetcherOf([
			{ body: '[]' },
			{ body: '[]' },
			{ body: '[]' },
			{ body: '[]' },
			{ body: '[]' }
		]);
		const api = makeApi(fetcher);
		await api.tickets();
		await api.tickets({ status: 'open' });
		await api.tickets({ status: 'hold' });
		await api.tickets();
		await api.tickets();
		expect(calls.map((c) => c.path)).toEqual([
			'/v1/tickets',
			'/v1/tickets?status=open',
			'/v1/tickets?status=hold',
			'/v1/tickets',
			'/v1/tickets'
		]);
	});

	it('addUpdate posts the house JSON shape (kind + body) with a content-type', async () => {
		const { fetcher, calls } = fetcherOf([{ status: 200, body: '{}' }]);
		await makeApi(fetcher).addUpdate('t1', 'internal', 'note');
		const [call] = calls;
		expect(call.path).toBe('/v1/tickets/t1/updates');
		expect(call.init?.method).toBe('POST');
		expect(call.init?.body).toBe(JSON.stringify({ kind: 'internal', body: 'note' }));
		expect(new Headers(call.init?.headers).get('content-type')).toBe('application/json');
	});

	it('signIn targets the better-auth email sign-in at /v1/auth', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '{}' }]);
		await makeApi(fetcher).signIn('m@k.dev', 'pw');
		expect(calls[0].path).toBe('/v1/auth/sign-in/email');
		expect(calls[0].init?.body).toBe(
			JSON.stringify({ email: 'm@k.dev', password: 'pw', callbackURL: '/' })
		);
	});

	it('savePreferences PATCHes /v1/preferences with the house JSON shape', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '{}' }]);
		await makeApi(fetcher).savePreferences({ colorMode: 'light' });
		const [call] = calls;
		expect(call.path).toBe('/v1/preferences');
		expect(call.init?.method).toBe('PATCH');
		expect(call.init?.body).toBe(JSON.stringify({ colorMode: 'light' }));
		expect(new Headers(call.init?.headers).get('content-type')).toBe('application/json');
	});
});

describe('api-client (the frame query surface)', () => {
	it('tickets() builds the full filter query (status, priority, clientId, assignedTo, q)', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '[]' }]);
		await makeApi(fetcher).tickets({
			status: 'open',
			priority: 'urgent',
			clientId: 'c1',
			assignedTo: 'u1',
			q: 'printer'
		});
		const [call] = calls;
		expect(call.path).toBe(
			'/v1/tickets?status=open&priority=urgent&clientId=c1&assignedTo=u1&q=printer'
		);
	});

	it('tickets() omits empty filters and URL-encodes values', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '[]' }, { body: '[]' }]);
		const api = makeApi(fetcher);
		await api.tickets({ status: 'hold', q: '' });
		await api.tickets({ q: 'a b + c&d' });
		expect(calls[0].path).toBe('/v1/tickets?status=hold');
		// URLSearchParams uses form-encoding: spaces become '+' (both
		// '+' and '%20' decode to a space on the server's query parse)
		expect(calls[1].path).toBe('/v1/tickets?q=a+b+%2B+c%26d');
	});

	it('clients() and staff() read the frame reference data', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '[]' }, { body: '[]' }]);
		const api = makeApi(fetcher);
		await api.clients();
		await api.staff();
		expect(calls.map((c) => c.path)).toEqual(['/v1/clients', '/v1/users']);
	});

	it('the notification bell reads count + list and marks read', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '{}' }, { body: '[]' }, { body: '{}' }]);
		const api = makeApi(fetcher);
		await api.notificationCount();
		await api.listNotifications(30);
		await api.markNotificationsRead({ all: true });
		expect(calls.map((c) => c.path)).toEqual([
			'/v1/notifications/count',
			'/v1/notifications?limit=30',
			'/v1/notifications/read'
		]);
		expect(calls[2].init?.method).toBe('POST');
		expect(calls[2].init?.body).toBe(JSON.stringify({ all: true }));
	});

	it('createTicket posts the house JSON shape', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '{}' }]);
		await makeApi(fetcher).createTicket({
			clientId: 'c1',
			subject: 'Printer is on fire',
			priority: 'high',
			tags: ['printer'],
			body: 'please help'
		});
		const [call] = calls;
		expect(call.path).toBe('/v1/tickets');
		expect(call.init?.method).toBe('POST');
		expect(call.init?.body).toBe(
			JSON.stringify({
				clientId: 'c1',
				subject: 'Printer is on fire',
				priority: 'high',
				tags: ['printer'],
				body: 'please help'
			})
		);
	});

	it('setPresence PATCHes /v1/me/presence with the house shape', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '{}' }]);
		await makeApi(fetcher).setPresence('away');
		const [call] = calls;
		expect(call.path).toBe('/v1/me/presence');
		expect(call.init?.method).toBe('PATCH');
		expect(call.init?.body).toBe(JSON.stringify({ presence: 'away' }));
	});

	it('slaConfig() reads /v1/sla/config', async () => {
		const { fetcher, calls } = fetcherOf([{ body: '{"enabled":false}' }]);
		await expect(makeApi(fetcher).slaConfig()).resolves.toEqual({ enabled: false });
		expect(calls[0].path).toBe('/v1/sla/config');
	});
});
