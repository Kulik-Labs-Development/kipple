import type { PageServerLoadEvent } from './$types';
import { redirect } from '@sveltejs/kit';

import { makeApi } from '$lib/api-client';

// Ticket list (the workspace home). The API scopes by role: staff see every
// ticket in their scope, contacts see their own (minus deleted).
export async function load(event: PageServerLoadEvent) {
	const { me } = await event.parent();
	if (!me) throw redirect(303, '/login');
	const active = event.url.searchParams.get('status') ?? 'all';
	const client = makeApi(event.fetch);
	const tickets = await client.tickets(active !== 'all' ? { status: active } : undefined);
	return { tickets, active };
}
