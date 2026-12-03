import type { RequestEvent } from '@sveltejs/kit'
import {
  BodyError,
  CompatReply,
  buildCompatRequest,
  errorResponse,
  findEntry,
  toResponse,
} from '$lib/compat/http'
import { unifiedTable } from '$lib/registration'

// The single SvelteKit server route for the whole /v1 API surface.
//
// The route table (src/registerApiRoutes.ts + the per-domain modules) is the
// source of truth for the surface — it is the verbatim port of the old
// apps/api route registrations, only de-versioned ('/tickets/:id' under the
// /v1 mount instead of '/api/tickets/:id'). Dispatching one catch-all through
// that table keeps the port boring: the handlers are the same code, the
// gate runs in hooks.server.ts, and the census is exactly the table entries.

async function run(event: RequestEvent) {
  const table = await unifiedTable()
  const path = event.url.pathname.replace(/^\/v1/, '') || '/'
  const entry = findEntry(table, event.request.method, path)
  if (!entry) {
    return new Response(JSON.stringify({ error: 'not_found', message: 'not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    })
  }
  const reply = new CompatReply()
  const request = await buildCompatRequest(event, entry)
  try {
    const result = await entry.handler(request, reply)
    return toResponse(reply, result)
  } catch (error) {
    if (error instanceof BodyError) {
      return new Response(JSON.stringify(error.errorBody), {
        status: error.status,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      })
    }
    return errorResponse(error)
  }
}

// SvelteKit looks the handler up as `mod[method]` off the server module
// namespace — the exports must be the upper-case HTTP methods.
export const GET = run
export const POST = run
export const PATCH = run
export const DELETE = run
export const OPTIONS = run
