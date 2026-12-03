// middleware.ts — the request gate the old apps/api/src/app.ts preHandler
// hooks carried, expressed for SvelteKit's request lifecycle.
//
// apiGate(event) is the single entry point, run from hooks.server.ts for
// every /v1/* request (production) and from the inject harness (tests).
// It does exactly what the two old hooks did, in order:
//   1. MFA-on-first-login gate (issue #32): a session whose user still
//      carries mfa_required is locked to /v1/me + the two-factor setup
//      endpoints. A valid API key bypasses it (there is no interactive
//      session to force TOTP enrollment on).
//   2. Bearer API key gate (Phase 2, row 1): `Authorization: Bearer kip_...`
//      resolves to the key's row (401 house shape when dead/unknown/
//      expired); a valid key proceeds AS THE CREATING USER, gated to its
//      scopes (route outside the scopes = 403). Session-authenticated
//      requests are never affected.

import { and, eq } from 'drizzle-orm'
import { toErrorBody } from '@kipple/shared'
import { authWithApiKey, scopeForRoute, type ApiKeyIdentity } from './api-keys'
import { getSession } from './access'
import { db } from './db'
import { twoFactor, users } from './db/schema'
import type { KitLikeEvent } from './compat/http'

export interface ApiKeyLocals {
  apiKeyAuth?: ApiKeyIdentity | null
}

// /v1/me (the UI reads it to render this screen) and the two-factor setup
// endpoints are reachable while the MFA gate is armed; everything else is
// gated.
const MFA_PASS = new Set([
  '/v1/me',
  '/v1/auth/two-factor/enable',
  '/v1/auth/two-factor/verify-totp',
])

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

export async function mfaGate(event: KitLikeEvent): Promise<Response | null> {
  const keyAuth = await authWithApiKey(event.request.headers.get('authorization'))
  if (keyAuth.status === 'ok') return null // the key path has no interactive session
  const session = await getSession({ headers: Object.fromEntries(event.request.headers) })
  if (!session?.session) return null
  if (session.user.role === 'contact') return null
  if (!session.user.mfaRequired) return null
  const [twoFactorRow] = await db
    .select({ id: twoFactor.id, verified: twoFactor.verified })
    .from(twoFactor)
    .where(eq(twoFactor.userId, session.user.id))
  if (twoFactorRow?.verified) {
    // self-heal: setup completed (possibly on another replica) — the flag
    // is one-shot and no longer gates anything. The no-op WHERE keeps this
    // a pure no-op once the column is already clear (the session payload
    // keeps the stale flag until the next sign-in).
    await db
      .update(users)
      .set({ mfaRequired: false })
      .where(and(eq(users.id, session.user.id), eq(users.mfaRequired, true)))
    return null
  }
  const path = event.url.pathname
  if (MFA_PASS.has(path)) return null
  return jsonResponse(403, {
    error: 'mfa_required',
    message: 'set up two-factor authentication to continue',
  })
}

export async function apiKeyGate(event: KitLikeEvent): Promise<Response | null> {
  const auth = await authWithApiKey(event.request.headers.get('authorization'))
  if (auth.status === 'unauthorized') {
    return jsonResponse(401, { error: 'unauthorized', message: 'invalid api key' })
  }
  if (auth.status !== 'ok') return null
  const scope = scopeForRoute(event.request.method, event.url.pathname)
  if (!scope || !auth.scopes.includes(scope)) {
    return jsonResponse(403, {
      error: 'forbidden',
      message: `api key is missing the required scope for this route${scope ? ` (${scope})` : ''}`,
    })
  }
  event.locals.apiKeyAuth = {
    user: auth.user,
    keyId: auth.keyId,
    keyName: auth.keyName,
    scopes: auth.scopes,
  }
  return null
}

/** The gate for one /v1 request. Returns a Response to short-circuit with,
 *  or null when the request may proceed (a valid key is recorded on
 *  event.locals for the handlers). */
export async function apiGate(event: KitLikeEvent): Promise<Response | null> {
  try {
    const mfa = await mfaGate(event)
    if (mfa) return mfa
    return await apiKeyGate(event)
  } catch (error) {
    return jsonResponse(500, toErrorBody(error))
  }
}
