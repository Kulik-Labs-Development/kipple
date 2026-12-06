import type { LayoutServerLoadEvent } from './$types';

import { type MeResponse, makeApi } from '$lib/api-client';

// SSR session + branding for every page. The dogfood rule in action: the
// layout loads through the same /v1 client the browser uses (event.fetch
// carries the incoming cookies, so this IS the /v1/me call).
// Branding (the instance name) rides /v1/me — the pure-SSR carve-out.
export async function load(event: LayoutServerLoadEvent): Promise<{
me: MeResponse | null;
setupRequired: boolean;
}> {
const fetch = event.fetch;
const client = makeApi(fetch);
const me = await client.me();
// First-run (legacy App mode): unauthenticated + the instance has no owner
// yet → the setup wizard renders instead of the login. A flag failure
// degrades to the login (legacy catch → 'login').
let setupRequired = false;
if (!me) {
try {
setupRequired = (await client.setupStatus()).setupRequired;
} catch {
setupRequired = false;
}
}
return { me, setupRequired };
}