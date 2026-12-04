// The per-endpoint dispatcher for the /v1 server routes.
//
// Each generated src/routes/v1/**/+server.ts pins exactly one route-table
// pattern: it imports handlerFor(pattern) and re-exports the SvelteKit
// method handlers. Dispatch runs through the same unified table the inject
// harness (compat/inject.ts) drives, so both surfaces share the compat
// contract — the 415 regression pin, the house empty-body 400, and the
// KippleError → status mapping all live in one place.
import {
	BodyError,
	CompatReply,
	buildCompatRequest,
	entryFor,
	errorResponse,
	toResponse
} from './compat/http';
import { unifiedTable } from './registration';
import type { RequestEvent } from '@sveltejs/kit';

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'OPTIONS';

type RouteHandler = (event: RequestEvent) => Promise<Response>;

const notFound = (): Response =>
	new Response(JSON.stringify({ error: 'not_found', message: 'not found' }), {
		status: 404,
		headers: { 'content-type': 'application/json; charset=utf-8' }
	});

/** Bind every SvelteKit method to one route-table pattern.
 *
 * The table is built lazily on the first request (memoized per process by
 * unifiedTable) because the register functions are async by signature.
 * HEAD rides on SvelteKit's own GET handling. A pattern missing from the
 * table 404s in the house shape (defensive — the routes are generated
 * from the table, so it cannot actually happen). */
export function handlerFor(pattern: string): Record<Method, RouteHandler> {
	const make =
		(method: Method): RouteHandler =>
		async (event) => {
			const table = await unifiedTable();
			const entry = entryFor(table, method, pattern);
			if (!entry) return notFound();
			const reply = new CompatReply();
			try {
				const request = await buildCompatRequest(event, entry);
				const result = await entry.handler(request, reply);
				return toResponse(reply, result);
			} catch (error) {
				if (error instanceof BodyError) {
					return new Response(JSON.stringify(error.errorBody), {
						status: error.status,
						headers: { 'content-type': 'application/json; charset=utf-8' }
					});
				}
				return errorResponse(error);
			}
		};
	return {
		GET: make('GET'),
		POST: make('POST'),
		PATCH: make('PATCH'),
		DELETE: make('DELETE'),
		OPTIONS: make('OPTIONS')
	};
}
