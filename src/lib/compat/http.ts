// compat/http.ts — the translation layer that lets the route handlers
// ported over from apps/api (Fastify 5) run on SvelteKit's REST surface
// unchanged in spirit.
//
// Each ported route module still exports `register*(app)`, where `app` is a
// small route table (get/post/patch/delete/options) mirroring the fastify
// registration surface the handlers were written against. Two consumers:
//   1. `mount()` (used by src/routes/v1/**/+server.ts) turns the table
//      entries into SvelteKit request handlers — the production path.
//   2. `compat/inject.ts` (the test harness) is a drop-in stand-in for
//      fastify's `app.inject()` that the ported parity suite drives.
//
// What is NOT ported 1:1: fastify's content-type parser pipeline. The old
// app had exactly two non-default parsers — the pass-through for the tus
// chunk type (uploads PATCH streams from the raw body) and the string
// parser on the NMS vendor route. Here the body mode is a per-route choice
// (`body: 'text'`) or the raw stream, and the default mode mirrors
// fastify's JSON pipeline: JSON bodies parse to objects, empty bodies stay
// `undefined` (the 415 regression contract), multipart bodies expose
// `parts()`, and anything else with a body is a 415 in the house shape.
import type { ApiKeyIdentity } from '../api-keys';
import { Readable } from 'node:stream';

import { KippleError } from '$lib/shared';

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'OPTIONS';

export type BodyMode = 'json' | 'text';

export type Handler = (request: CompatRequest, reply: CompatReply) => Promise<unknown>;

// Discriminated union (the fastify part shape the handlers were written
// against): file parts carry the stream, field parts the value.
export type CompatPart =
	| { type: 'file'; fieldname: string; filename: string; mimetype: string; file: Readable }
	| { type: 'field'; fieldname: string; value: string };

export interface CompatRequest {
	method: string;
	url: string;
	params: Record<string, string>;
	query: Record<string, string | string[] | undefined>;
	headers: Record<string, string | undefined>;
	body: unknown;
	/** Set by the API-key gate (hooks.server.ts / the inject harness) when
	 *  the request authenticated with a valid `Bearer kip_...` key — the
	 *  SvelteKit-side home of the old `request.apiKeyAuth` extension. */
	apiKeyAuth?: ApiKeyIdentity | null;
	/** The raw request stream. The tus chunk PATCH streams from this
	 *  (the old `request.raw` under the registered pass-through parser). */
	raw: Readable;
	isMultipart(): boolean;
	parts(): AsyncGenerator<CompatPart, void, unknown>;
}

export interface RouteEntry {
	method: Method;
	pattern: string;
	names: string[];
	regex: RegExp;
	body: BodyMode;
	handler: Handler;
}

export interface RouteTable {
	get(pattern: string, handler: Handler): void;
	post(pattern: string, handler: Handler, opts?: { body?: BodyMode }): void;
	patch(pattern: string, handler: Handler): void;
	delete(pattern: string, handler: Handler): void;
	options(pattern: string, handler: Handler): void;
	/** No-op port of fastify's `addContentTypeParser` — the two old
	 *  registrations (tus chunk pass-through, NMS vendor string parser) are
	 *  covered by the per-route `body` mode + `request.raw`. Kept so the
	 *  ported route files read the same. */
	addContentTypeParser(
		_type: string | string[],
		_parser?: (
			request: unknown,
			payload: unknown,
			done: (err: null | Error, body?: undefined) => void
		) => void
	): void;
	entries: RouteEntry[];
}

/** The SvelteKit request event, structurally (mount() consumes this; the
 *  inject harness builds it). */
export interface KitLikeEvent {
	request: Request;
	url: URL;
	params: Record<string, string>;
	locals: { apiKeyAuth?: ApiKeyIdentity | null };
}

export class CompatReply {
	status = 200;
	sent = false;
	hijacked = false;
	headers = new Map<string, string[]>();
	body: unknown = undefined;
	location: string | undefined = undefined;

	code(status: number): this {
		this.status = status;
		return this;
	}

	header(name: string, value: string): this {
		const key = name.toLowerCase();
		const list = this.headers.get(key) ?? [];
		list.push(String(value));
		this.headers.set(key, list);
		return this;
	}

	redirect(location: string, status?: number): this {
		this.status = status ?? 302;
		this.location = location;
		this.header('location', location);
		return this;
	}

	hijack(): void {
		this.hijacked = true;
	}

	send(body?: unknown): this {
		this.body = body;
		this.sent = true;
		return this;
	}
}

/** Thrown by the body pipeline for the two fastify body errors the old
 *  error handler mapped to client-visible statuses (bad JSON, and
 *  `FST_ERR_CTP_INVALID_MEDIA_TYPE` -> 415 in the house shape). */
export class BodyError extends Error {
	constructor(
		public readonly status: number,
		public readonly errorBody: { error: string; message: string }
	) {
		super(errorBody.message);
	}
}

const TUS_CHUNK_CONTENT_TYPE = 'application/offset+octet-stream';

function compile(pattern: string): { names: string[]; regex: RegExp } {
	const names: string[] = [];
	const source = pattern.replace(/:[^/]+/g, (match) => {
		names.push(match.slice(1));
		return '([^/]+)';
	});
	return { names, regex: new RegExp(`^${source}$`) };
}

export function createTable(): RouteTable {
	const entries: RouteEntry[] = [];
	const add = (method: Method, pattern: string, handler: Handler, body: BodyMode = 'json') => {
		entries.push({ method, pattern, body, handler, ...compile(pattern) });
	};
	return {
		get: (pattern, handler) => add('GET', pattern, handler),
		post: (pattern, handler, opts) => add('POST', pattern, handler, opts?.body),
		patch: (pattern, handler) => add('PATCH', pattern, handler),
		delete: (pattern, handler) => add('DELETE', pattern, handler),
		options: (pattern, handler) => add('OPTIONS', pattern, handler),
		addContentTypeParser: () => undefined, // no-op, see the interface
		entries
	};
}

export function findEntry(table: RouteTable, method: string, path: string): RouteEntry | null {
	const wanted = method.toUpperCase();
	for (const entry of table.entries) {
		if (entry.method !== wanted && !(wanted === 'HEAD' && entry.method === 'GET')) continue;
		if (entry.regex.test(path)) return entry;
	}
	return null;
}

function safeDecode(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

export function matchParams(entry: RouteEntry, path: string): Record<string, string> {
	const match = entry.regex.exec(path);
	const params: Record<string, string> = {};
	if (match) {
		entry.names.forEach((name, i) => {
			params[name] = safeDecode(match[i + 1]);
		});
	}
	return params;
}

async function readIncoming(
	request: Request,
	mode: BodyMode
): Promise<{ body: unknown; raw: Readable }> {
	if (mode === 'text') {
		// The old encapsulated string parser on the NMS vendor route: the body
		// must survive as raw text (JSON or form-encoded).
		return { body: await request.text(), raw: Readable.from([]) };
	}
	if (request.body === null) {
		// No body at all: fastify never ran the parser, so request.body stayed
		// undefined. THIS is the 415 regression contract — a body-less,
		// no-content-type POST must reach the handler (the old web client's
		// POST /api/time/stop shape), never a 415 / empty-JSON-body error.
		return { body: undefined, raw: Readable.from([]) };
	}
	const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
	if (contentType.includes('multipart/form-data')) {
		// The old @fastify/multipart pipeline: request.body stays undefined and
		// the handler walks parts(). The stream is left live for parts() — it
		// must not be read here or downstream (a read locks it).
		return { body: undefined, raw: Readable.from([]) };
	}
	if (contentType === TUS_CHUNK_CONTENT_TYPE) {
		// The old registered pass-through parser: the body is never consumed
		// here, the PATCH handler streams request.raw. The only branch that
		// hands back a live stream — every other branch is fully materialized
		// before this point.
		return {
			body: undefined,
			raw: Readable.fromWeb(
				request.body as unknown as import('node:stream/web').ReadableStream
			) as unknown as Readable
		};
	}
	const text = await request.text();
	if (text === '') return { body: undefined, raw: Readable.from([]) };
	if (contentType.includes('application/json') || contentType === '') {
		try {
			return { body: JSON.parse(text), raw: Readable.from([]) };
		} catch {
			throw new BodyError(400, { error: 'bad_request', message: 'invalid JSON body' });
		}
	}
	// The old FST_ERR_CTP_INVALID_MEDIA_TYPE mapping in the app error handler.
	throw new BodyError(415, {
		error: 'unsupported_media_type',
		message: 'unsupported content-type for this endpoint'
	});
}

export async function buildCompatRequest(
	event: KitLikeEvent,
	entry: RouteEntry
): Promise<CompatRequest> {
	const headers: Record<string, string | undefined> = {};
	for (const [name, value] of event.request.headers) headers[name.toLowerCase()] = value;
	const query: Record<string, string | string[] | undefined> = {};
	for (const [key, value] of event.url.searchParams) {
		const existing = query[key];
		if (existing === undefined) query[key] = value;
		else if (Array.isArray(existing)) existing.push(value);
		else query[key] = [existing, value];
	}
	const { body, raw } = await readIncoming(event.request, entry.body);
	return {
		method: event.request.method.toUpperCase(),
		url: `${event.url.pathname}${event.url.search}`,
		params: event.params,
		query,
		headers,
		body,
		apiKeyAuth: event.locals.apiKeyAuth ?? null,
		raw,
		isMultipart: () =>
			(event.request.headers.get('content-type') ?? '').includes('multipart/form-data'),
		parts: () => multipartParts(event.request)
	};
}

// The old @fastify/multipart pipeline (busboy, preservePath: false) stripped
// directory components from the multipart filename before the handler saw it
// (the '../../evil.png' upload test). The FormData File keeps the raw name,
// so mirror busboy's basename here.
function multipartBasename(path: string): string {
	for (let i = path.length - 1; i >= 0; --i) {
		const code = path.charCodeAt(i);
		if (code === 0x2f || code === 0x5c) {
			// '/' or '\\'
			const tail = path.slice(i + 1);
			return tail === '..' || tail === '.' ? '' : tail;
		}
	}
	return path === '..' || path === '.' ? '' : path;
}

async function* multipartParts(request: Request): AsyncGenerator<CompatPart, void, unknown> {
	const form = await request.formData();
	for (const [fieldname, value] of form.entries()) {
		if (value instanceof File) {
			yield {
				type: 'file',
				fieldname,
				filename: multipartBasename(value.name),
				mimetype: value.type,
				file: Readable.fromWeb(
					value.stream() as unknown as import('node:stream/web').ReadableStream
				) as unknown as Readable
			};
		} else {
			yield { type: 'field', fieldname, value: String(value) };
		}
	}
}

export function toResponse(reply: CompatReply, result: unknown): Response {
	const headers = new Headers();
	const sorted = [...reply.headers.entries()].sort((a, b) => a[0].localeCompare(b[0]));
	for (const [name, values] of sorted) {
		for (const value of values) headers.append(name, value);
	}
	const status = reply.status;
	let body: BodyInit | null = null;
	const payload = reply.sent ? reply.body : result;
	if (payload !== undefined && payload !== null) {
		if (payload instanceof Readable) {
			body = Readable.toWeb(payload) as unknown as BodyInit;
		} else if (Buffer.isBuffer(payload) || payload instanceof Uint8Array) {
			body = new Uint8Array(payload);
		} else if (typeof payload === 'string') {
			body = payload;
			if (!reply.headers.has('content-type'))
				headers.set('content-type', 'text/plain; charset=utf-8');
		} else {
			body = JSON.stringify(payload);
			if (!reply.headers.has('content-type'))
				headers.set('content-type', 'application/json; charset=utf-8');
		}
	}
	if (status === 204 || status === 304) body = null;
	if (reply.location !== undefined && !reply.sent) body = null; // redirects carry no body
	return new Response(body, { status, headers });
}

export function errorResponse(error: unknown): Response {
	if (error instanceof KippleError) {
		return new Response(JSON.stringify({ error: error.code, message: error.message }), {
			status: error.status,
			headers: { 'content-type': 'application/json; charset=utf-8' }
		});
	}
	return new Response(JSON.stringify({ error: 'internal', message: 'internal server error' }), {
		status: 500,
		headers: { 'content-type': 'application/json; charset=utf-8' }
	});
}

/** Turn one route table entry into a SvelteKit request handler.
 *
 * Each per-endpoint +server.ts mounts exactly one pattern of one domain's
 * table. The register functions are async by signature, so the table is
 * built lazily on the first request (memoized per module) rather than at
 * import time. Methods the entry does not define 405 (house shape). */
export function mountEndpoint(
	pattern: string,
	register: (app: RouteTable) => void | Promise<void>
): Record<string, (event: KitLikeEvent) => Promise<Response>> {
	type Handler = (event: KitLikeEvent) => Promise<Response>;
	let handlers: Promise<Record<string, Handler>> | null = null;
	const ensure = (): Promise<Record<string, Handler>> => {
		if (!handlers) {
			handlers = (async () => {
				const table = createTable();
				await register(table);
				const picked: Record<string, Handler> = {};
				for (const entry of table.entries) {
					if (entry.pattern !== pattern) continue;
					picked[entry.method] = async (event) => {
						const reply = new CompatReply();
						const request = await buildCompatRequest(event, entry);
						try {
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
				}
				return picked;
			})();
		}
		return handlers;
	};
	const make = (method: Method) => async (event: KitLikeEvent) => {
		const h = (await ensure())[method];
		if (!h) {
			return new Response(
				JSON.stringify({ error: 'method_not_allowed', message: 'method not allowed' }),
				{
					status: 405,
					headers: { 'content-type': 'application/json; charset=utf-8' }
				}
			);
		}
		return h(event);
	};
	return {
		GET: make('GET'),
		POST: make('POST'),
		PATCH: make('PATCH'),
		DELETE: make('DELETE'),
		OPTIONS: make('OPTIONS')
	};
}
