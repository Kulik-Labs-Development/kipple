import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'
import { magicLink, twoFactor } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { sendPresenceEvent } from './events'
import * as schema from './db/schema'
import { sendMagicLinkEmail } from './mail'

const baseURL = process.env.PUBLIC_URL ?? 'http://localhost:3000'

/**
 * Origins trusted on top of the static list: the origin the request is being
 * addressed to, so the instance works from any host it is reachable at (LAN
 * IP, localhost, a reverse-proxied domain, a tunnel) without enumerating each
 * one in trustedOrigins.
 *
 * CSRF-safe: better-auth validates the request's Origin/Referer (attacker-
 * controllable on a cross-site request) against this list. `Host` is a
 * forbidden browser header — on a same-origin request it equals the Origin,
 * and on a cross-site CSRF request it is the VICTIM's instance while the
 * Origin is the attacker's page, which still won't match. The X-Forwarded
 * headers are honored only when a trusted proxy is expected to set/strip
 * them (TRUST_PROXY=true, set in deploy/docker-compose.proxy.yml); otherwise
 * they are client-spoofable and are ignored in favor of Host.
 */
export function dynamicTrustedOrigins(request?: Request): (string | null | undefined)[] {
  const trustProxy = process.env.TRUST_PROXY === 'true'
  const origins: (string | null | undefined)[] = [
    baseURL,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]
  if (!request) return origins
  const rawHost =
    (trustProxy ? request.headers.get('x-forwarded-host') : null) ?? request.headers.get('host')
  const host = (rawHost ?? '').split(',')[0].trim()
  if (!host) return origins
  const proto = trustProxy
    ? (request.headers.get('x-forwarded-proto') ?? '').split(',')[0].trim()
    : ''
  for (const scheme of proto ? [proto] : ['http', 'https']) {
    try {
      origins.push(new URL(`${scheme}://${host}`).origin)
    } catch {
      // Host without a parseable authority — nothing to trust.
    }
  }
  return origins
}

// The better-auth instance, built on first use rather than at module load:
// the old fastify app only ever ran from source (env always set), but the
// SvelteKit build evaluates the route modules without env and better-auth
// rejects a missing secret in production mode. The hooks.server.ts boot seam
// calls getAuth() on the first /healthz|/v1 request, so a missing
// AUTH_SECRET still fails on the first request (the old pre-listen
// construction, ported to request-time boot).
//
// The options stay an inline literal inside createAuth (like the old
// `export const auth = betterAuth({...})`) so better-auth's generic
// inference of the user additionalFields (role/presence/authSource/...) is
// preserved — hoisting the options to a named const widens the literal
// types and the inference falls back to the default user shape.
function createAuth() {
  return betterAuth({
    baseURL,
    // The auth API rides the versioned surface (the old apps/api mounted it
    // at /api/auth/*); cookie/session semantics are otherwise unchanged.
    basePath: '/v1/auth',
    secret: process.env.AUTH_SECRET,
    appName: 'Kipple',
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        ...schema,
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    user: {
      additionalFields: {
        role: {
          type: ['superuser', 'admin', 'agent', 'contact'],
          required: true,
          defaultValue: 'agent',
          input: false,
        },
        presence: {
          type: ['online', 'away', 'busy', 'offline'],
          required: true,
          defaultValue: 'offline',
          input: false,
        },
        // Self-service magic-link login for staff (issue #98). Off by default;
        // only written through POST /api/me/magic-link, and the send gate in
        // mail.ts honors it. `input: false` keeps it out of better-auth's own
        // sign-up/sign-in payloads.
        magicLinkEnabled: {
          type: ['boolean'],
          required: true,
          defaultValue: false,
          input: false,
        },
        authSource: {
          type: 'string',
          required: true,
          defaultValue: 'local',
          input: false,
        },
        // MFA on first login (issue #32): set when an invited staff account is
        // accepted; the API gate blocks everything except two-factor setup
        // until a TOTP device is verified, then the gate clears it.
        mfaRequired: {
          type: 'boolean',
          required: true,
          defaultValue: false,
          input: false,
        },
        // Profile fields (user settings page). `input: false` keeps them out of
        // better-auth's own sign-up/sign-in payloads — they are written through
        // /api/me/profile only.
        phone: { type: 'string', required: false, input: false },
        address: { type: 'string', required: false, input: false },
        office: { type: 'string', required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Staff start every session online — a fresh authentication resets
          // presence to online (the topbar picker stays the override). Contacts
          // are portal users, not staff, so their presence is left untouched.
          after: async (session) => {
            const [row] = await db
              .select({ role: schema.users.role })
              .from(schema.users)
              .where(eq(schema.users.id, session.userId))
            if (row && row.role !== 'contact') {
              await db
                .update(schema.users)
                .set({ presence: 'online' })
                .where(eq(schema.users.id, session.userId))
              // fan out so connected workspaces see the green dot immediately
              // (issue #96 — presence is the first event on the SSE channel)
              sendPresenceEvent(session.userId, 'online')
            }
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    trustedOrigins: dynamicTrustedOrigins,
    plugins: [
      twoFactor({ issuer: 'Kipple' }),
      // Passwordless sign-in for client portal accounts. The hook below decides
      // who actually receives an email (local contacts only); the plugin's
      // request response is identical either way, so it cannot be used to
      // probe which emails are accounts.
      magicLink({
        expiresIn: 600,
        storeToken: 'hashed',
        disableSignUp: true,
        rateLimit: { window: 600, max: 5 },
        sendMagicLink: async ({ email, url }) => {
          await sendMagicLinkEmail(email, url)
        },
      }),
    ],
  })
}

let instance: ReturnType<typeof createAuth> | null = null

/** The shared better-auth instance (constructed on first use — see above). */
export function getAuth(): ReturnType<typeof createAuth> {
  if (!instance) instance = createAuth()
  return instance
}
