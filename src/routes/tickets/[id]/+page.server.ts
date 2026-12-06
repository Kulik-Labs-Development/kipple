import type { PageServerLoadEvent } from './$types';
import { error, redirect } from '@sveltejs/kit';

import { ApiError, makeApi, type StaffRow } from '$lib/api-client';

// The ticket URL is the SLIDE-OVER deep link (F-07): the page renders the
// queue (same data as /) + the ticket detail as a slide-over panel. The
// queue list/clients/staff/SLA mirror the home loader so the rail under
// the panel is byte-identical to /; the detail is fetched by id.
export async function load(event: PageServerLoadEvent) {
const { me } = await event.parent();
if (!me) throw redirect(303, '/login');
// Contact sessions never render the workspace (the layout shows the
// client portal on every route) — skip the workspace fetches.
if (me.user.role === 'contact') {
return {
tickets: [],
clients: [],
staff: [],
slaEnabled: false,
slaConfig: null,
ticket: null
};
}
const client = makeApi(event.fetch);
const isStaff = me.user.role !== 'contact';
try {
const [tickets, clients, staff, sla, ticket] = await Promise.all([
client.tickets(),
client.clients(),
isStaff ? client.staff() : Promise.resolve([] as StaffRow[]),
isStaff ? client.slaConfig().catch(() => null) : Promise.resolve(null),
client.ticket(event.params.id)
]);
return {
tickets,
clients,
staff,
slaEnabled: sla?.enabled ?? false,
slaConfig: sla,
ticket
};
} catch (err) {
if (err instanceof ApiError && err.status === 404) throw error(404, 'Ticket not found');
throw err;
}
}
