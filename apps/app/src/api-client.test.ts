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
