// hooks.server.ts — runs the /v1 gate (MFA-on-first-login + bearer API key,
// the ported pair of old apps/api preHandler hooks) for every /v1 request.
// The M1 surface is API-only: no UI routes exist yet, so nothing else needs
// hooks here.

import { type RequestEvent } from '@sveltejs/kit'
import { runMigrations } from '$lib/db/migrate'
import { getAuth } from '$lib/auth'
import { apiGate } from '$lib/middleware'

let migrationsPromise: Promise<void> | null = null

function ensureMigrations(): Promise<void> {
  // The old api container ran Drizzle migrations on boot before listening;
  // the SvelteKit boot seam is the first request (idempotent — the migrator
  // is a watermark and skips applied entries).
  if (!migrationsPromise) {
    migrationsPromise = runMigrations().catch((error: unknown) => {
      migrationsPromise = null
      throw error
    })
  }
  return migrationsPromise
}

export const handle = async ({
  event,
  resolve,
}: {
  event: RequestEvent
  resolve: (event: RequestEvent) => Promise<Response>
}) => {
  const path = event.url.pathname
  if (path === '/healthz' || path.startsWith('/v1/')) {
    await ensureMigrations()
    // Construct better-auth on the first request: its secret validation
    // throws here when AUTH_SECRET is missing (the old app's pre-listen
    // construction, ported to the request-time boot seam).
    getAuth()
  }
  if (path.startsWith('/v1/')) {
    const blocked = await apiGate(event)
    if (blocked) return blocked
  }
  return resolve(event)
}
