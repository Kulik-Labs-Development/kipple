import type { LayoutServerLoadEvent } from './$types';

import {
	makeApi,
	type ClientRow,
	type MeResponse,
	type StaffRow,
	type TicketRow
} from '#lib/api-client';

// SSR session + branding for every page. The dogfood rule in action: the
// layout loads through the same /v1 client the browser uses (event.fetch
// carries the incoming cookies, so this IS the /v1/me call).
// Branding (the instance name) rides /v1/me — the pure-SSR carve-out.
//
// The queue data (tweaks #1: the queue lives in the sidebar tab on every
// staff route) loads here, once — the old per-page queue loaders
// (+page.server.ts, the tickets/[id] copy) are gone. Contact sessions
// get empty arrays (the portal loads its own list client-side);
// unauthenticated pages (login/setup/invite) skip the fetches.
export async function load(event: LayoutServerLoadEvent): Promise<{
	me: MeResponse | null;
	setupRequired: boolean;
	tickets: TicketRow[];
	clients: ClientRow[];
	staff: StaffRow[];
	slaEnabled: boolean;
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
	if (!me || me.user.role === 'contact') {
		return { me, setupRequired, tickets: [], clients: [], staff: [], slaEnabled: false };
	}
	const [tickets, clients, staff, sla] = await Promise.all([
		client.tickets(),
		client.clients(),
		client.staff(),
		client.slaConfig().catch(() => null)
	]);
	return {
		me,
		setupRequired,
		tickets,
		clients,
		staff,
		slaEnabled: sla?.enabled ?? false
	};
}
