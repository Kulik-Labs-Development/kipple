import type { PageServerLoadEvent } from './$types';
import { error, redirect } from '@sveltejs/kit';

import { ApiError, makeApi } from '#lib/api-client';

// The ticket URL is the deep link (tweaks #1): the queue lives in the
// sidebar tab (the layout loads it); this route only adds the ticket
// detail + the SLA config for the detail's chips.
export async function load(event: PageServerLoadEvent) {
	const { me } = await event.parent();
	if (!me) throw redirect(303, '/login');
	// Contact sessions never render the workspace (the layout shows the
	// client portal on every route).
	if (me.user.role === 'contact') {
		return { slaConfig: null, ticket: null };
	}
	const client = makeApi(event.fetch);
	try {
		const [sla, ticket] = await Promise.all([
			client.slaConfig().catch(() => null),
			client.ticket(event.params.id)
		]);
		return {
			slaConfig: sla,
			ticket
		};
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) throw error(404, 'Ticket not found');
		throw err;
	}
}
