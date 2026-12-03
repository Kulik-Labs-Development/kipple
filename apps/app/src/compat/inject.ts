// compat/inject.ts — the ported parity suite's stand-in for fastify's
// `app.inject()`. The ported test files keep their `app.inject({ method,
// url, headers, payload })` call sites verbatim; only `buildApp()` (which
// now builds a route table + the gate) changes, and the response object is
// the `TestResponse` below (same surface the tests use: statusCode,
// headers, json(), rawPayload).

import {
  BodyError,
  CompatReply,
  buildCompatRequest,
  createTable,
  errorResponse,
  findEntry,
  matchParams,
  toResponse,
  type RouteTable,
} from './http'
import { apiGate, type ApiKeyLocals } from '../middleware'
import { getAuth } from '../auth'
import { db } from '../db'
import { users } from '../db/schema'

export interface InjectOptions {
  method: string
  url: string
  headers?: Record<string, string>
  payload?: string | object | Buffer
}

export interface TestResponse {
  statusCode: number
  headers: Record<string, string | string[]>
  rawPayload: Buffer
  /** Alias of rawPayload — the old fastify inject surface. */
  payload: Buffer
  // why: the ported parity suite (written against fastify's inject) reads
  // `res.json().field` untyped; fastify's json() was `any`, so the parity
  // port keeps `any` rather than re-typing ~12000 lines of assertions.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json(): any
  text(): string
}

type Register = (app: RouteTable) => void | Promise<void>

export async function buildApp(register: Register) {
  const table = createTable()
  await register(table)
  return {
    async inject(options: InjectOptions): Promise<TestResponse> {
      const url = new URL(options.url, 'http://localhost')
      const method = options.method.toUpperCase()
      const headers = new Headers(options.headers ?? {})
      let body: BodyInit | null = null
      let jsonBody = false
      if (options.payload !== undefined) {
        if (Buffer.isBuffer(options.payload)) {
          body = new Uint8Array(options.payload)
        } else if (typeof options.payload === 'string') {
          body = options.payload
        } else {
          body = JSON.stringify(options.payload)
          jsonBody = true
        }
      }
      if (!headers.has('content-type') && jsonBody) {
        headers.set('content-type', 'application/json; charset=utf-8')
      }
      const request = new Request(
        url.toString(),
        {
          method,
          headers,
          body: body === null || method === 'GET' || method === 'HEAD' ? undefined : body,
          // node's undici wants duplex on requests that carry a body; the DOM
          // lib's RequestInit predates the field, hence the cast.
          duplex: 'half',
        } as RequestInit,
      )
      const locals: ApiKeyLocals = {}
      // The table patterns are de-versioned (relative to the /v1 mount),
      // same as the production catch-all dispatch.
      const path = url.pathname.replace(/^\/v1/, '') || '/'
      const entry = findEntry(table, method, path)
      let response: Response
      if (entry) {
        // The same gate the production hooks.server.ts runs — a keyed test
        // request exercises the real scope/401/403 path.
        const blocked = await apiGate({
          request,
          url,
          params: matchParams(entry, url.pathname),
          locals,
        })
        if (blocked) {
          response = blocked
        } else {
          const reply = new CompatReply()
          try {
            const compat = await buildCompatRequest(
              { request, url, params: matchParams(entry, path), locals },
              entry,
            )
            const result = await entry.handler(compat, reply)
            response = toResponse(reply, result)
          } catch (error) {
            response =
              error instanceof BodyError
                ? new Response(JSON.stringify(error.errorBody), {
                    status: error.status,
                    headers: { 'content-type': 'application/json; charset=utf-8' },
                  })
                : errorResponse(error)
          }
        }
      } else if (path === '/auth' || path.startsWith('/auth/')) {
        // The better-auth surface: production serves it through
        // src/routes/v1/auth/[...path]/+server.ts. The harness runs the same
        // gate + dispatch so sign-in/sign-up/magic-link flows exercise the
        // real handler (not a table re-implementation).
        const blocked = await apiGate({ request, url, params: {}, locals })
        response = blocked ?? (await dispatchAuth(request))
      } else {
        response = new Response(JSON.stringify({ error: 'not_found', message: 'not found' }), {
          status: 404,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        })
      }
      return toTestResponse(response)
    },
  }
}

// Mirrors src/routes/v1/auth/[...path]/+server.ts: public self-signup
// closes once the instance has any user (the setup wizard creates the
// first one); everything else forwards to the better-auth handler.
async function instanceHasUsers(): Promise<boolean> {
  const [row] = await db.select({ id: users.id }).from(users).limit(1)
  return row !== undefined
}

async function dispatchAuth(request: Request): Promise<Response> {
  if (request.method === 'POST' && new URL(request.url).pathname === '/v1/auth/sign-up/email') {
    if (await instanceHasUsers()) {
      return new Response(
        JSON.stringify({ error: 'forbidden', message: 'Signups are closed on this instance' }),
        {
          status: 403,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        },
      )
    }
  }
  try {
    return await getAuth().handler(request)
  } catch {
    return new Response(JSON.stringify({ error: 'internal', message: 'internal server error' }), {
      status: 500,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    })
  }
}

async function toTestResponse(response: Response): Promise<TestResponse> {
  const headers: Record<string, string | string[]> = {}
  for (const [name, value] of response.headers) {
    const key = name.toLowerCase()
    if (key in headers) {
      const existing = headers[key]
      headers[key] = Array.isArray(existing) ? [...existing, value] : [existing, value]
    } else {
      headers[key] = value
    }
  }
  const rawPayload = Buffer.from(await response.arrayBuffer())
  const text = new TextDecoder().decode(rawPayload)
  return {
    statusCode: response.status,
    headers,
    rawPayload,
    payload: rawPayload,
    json: () => JSON.parse(text),
    text: () => text,
  }
}
