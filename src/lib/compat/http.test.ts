// compat/http unit pins (adversarial review round 1): the body-pipeline
// error shapes and the streaming Response pass-through in toResponse.
import { describe, expect, it } from 'vitest';
import {
	BodyError,
	CompatReply,
	buildCompatRequest,
	toResponse,
	type KitLikeEvent,
	type RouteEntry
} from './http';

const entry: RouteEntry = {
	method: 'POST',
	pattern: '/clients',
	names: [],
	regex: /^\/clients$/,
	body: 'json',
	handler: async () => undefined
};

const eventFor = (request: Request): KitLikeEvent => ({
	request,
	url: new URL('http://localhost/v1/clients'),
	params: {},
	locals: {}
});

describe('buildCompatRequest (body pipeline)', () => {
	it('keeps the 415 pin: a body-less POST stays undefined (reaches the handler)', async () => {
		const request = new Request('http://localhost/v1/clients', {
			method: 'POST',
			headers: { 'content-type': 'application/octet-stream' }
		});
		const compat = await buildCompatRequest(eventFor(request), entry);
		expect(compat.body).toBeUndefined();
	});

	it('maps malformed JSON to a 400 BodyError in the house shape', async () => {
		const request = new Request('http://localhost/v1/clients', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: '{not json',
			duplex: 'half'
		} as RequestInit);
		const error: unknown = await buildCompatRequest(eventFor(request), entry).catch((e) => e);
		expect(error).toBeInstanceOf(BodyError);
		expect(error).toMatchObject({
			status: 400,
			errorBody: { error: 'bad_request', message: 'invalid JSON body' }
		});
	});

	it('maps an unsupported content-type to a 415 BodyError in the house shape', async () => {
		const request = new Request('http://localhost/v1/clients', {
			method: 'POST',
			headers: { 'content-type': 'application/octet-stream' },
			body: 'xyz',
			duplex: 'half'
		} as RequestInit);
		const error: unknown = await buildCompatRequest(eventFor(request), entry).catch((e) => e);
		expect(error).toBeInstanceOf(BodyError);
		expect(error).toMatchObject({
			status: 415,
			errorBody: { error: 'unsupported_media_type', message: 'unsupported content-type for this endpoint' }
		});
	});
});

describe('toResponse (streaming payloads)', () => {
	it('passes a native Response through untouched (SSE /v1/events)', () => {
		const sse = new Response('data: hello\n\n', {
			status: 200,
			headers: { 'content-type': 'text/event-stream' }
		});
		expect(toResponse(new CompatReply(), sse)).toBe(sse);
	});
});
