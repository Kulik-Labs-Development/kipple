import type { ApiKeyIdentity } from '$lib/api-keys'

declare global {
  namespace App {
    interface Locals {
      /** Set by the API-key bearer gate (hooks.server.ts) when the request
       *  authenticated with a valid `Authorization: Bearer kip_...` key —
       *  the SvelteKit-side home of the old apps/api `request.apiKeyAuth`
       *  (Phase 2, row 1). */
      apiKeyAuth?: ApiKeyIdentity | null
    }
  }
}

export {}
