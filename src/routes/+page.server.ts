import type { PageServerLoadEvent } from './$types';
import { redirect } from '@sveltejs/kit';

import { makeApi, type StaffRow } from '#lib/api-client';

// Queue home (the workspace). The list is the FULL scope-filtered set
// (the API's client-scope is applied server-side); the rail's live
// counts are derived from it (the /v1 surface has no count endpoint).
// Staff-only extras (the assignee names, the SLA flag) are skipped for
// contact sessions — /v1/users is staff-only by design.
export async function load(event: PageServerLoadEvent) {
const { me } = await event.parent();
if (!me) throw redirect(303, '/login');
// Contact sessions never render the workspace (the layout shows the
// client portal on every route) — skip the workspace fetches (the
// portal loads its own list client-side, legacy behavior).
if (me.user.role === 'contact') {
return { tickets: [], clients: [], staff: [], slaEnabled: false };
}
const client = makeApi(event.fetch);
const isStaff = me.user.role !== 'contact';
const [tickets, clients, staff, sla] = await Promise.all([
client.tickets(),
client.clients(),
isStaff ? client.staff() : Promise.resolve([] as StaffRow[]),
isStaff ? client.slaConfig().catch(() => null) : Promise.resolve(null)
]);
return {
tickets,
clients,
staff,
slaEnabled: sla?.enabled ?? false
};
}
