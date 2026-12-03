import type { RequestEvent } from '@sveltejs/kit'
import { getAuth } from '$lib/auth'
import { db } from '$lib/db'
import { users } from '$lib/db/schema'

// The better-auth API, mounted at /v1/auth (the old apps/api mounted the
// same handler at /api/auth/*). Cookie/session semantics are unchanged;
// only the mount moved under the versioned surface.

async function instanceHasUsers(): Promise<boolean> {
  const [row] = await db.select({ id: users.id }).from(users).limit(1)
  return row !== undefined
}

function authRequest(event: RequestEvent): Request {
  // better-auth resolves its routes off the URL path (basePath /v1/auth);
  // the rest params carry the subpath.
  const rest = event.params.path ?? ''
  const url = new URL(event.url.origin + `/v1/auth${rest ? '/' + rest : ''}${event.url.search}`)
  // duplex is required by node's undici for stream bodies; the DOM lib's
  // RequestInit predates the field, hence the cast.
  return new Request(
    url.toString(),
    {
      method: event.request.method,
      headers: event.request.headers,
      body:
        event.request.method === 'GET' || event.request.method === 'HEAD'
          ? undefined
          : event.request.body,
      duplex: 'half',
    } as RequestInit,
  )
}

async function run(event: RequestEvent) {
  // Public self-signup closes once the instance has any user (the setup
  // wizard creates the first one). Staff-provisioned accounts go through
  // the api directly, never through this endpoint.
  const pathname = `/v1/auth${event.params.path ? '/' + event.params.path : ''}`
  if (event.request.method === 'POST' && pathname === '/v1/auth/sign-up/email') {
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
    return await getAuth().handler(authRequest(event))
  } catch {
    return new Response(JSON.stringify({ error: 'internal', message: 'internal server error' }), {
      status: 500,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    })
  }
}

// SvelteKit looks the handler up as `mod[method]` — upper-case exports.
export const GET = run
export const POST = run
