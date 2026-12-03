import type { PageServerLoadEvent } from './$types';
import { error, redirect } from '@sveltejs/kit';

import { ApiError, makeApi } from '$lib/api-client';

export async function load(event: PageServerLoadEvent) {
	const { me } = await event.parent();
	if (!me) throw redirect(303, '/login');
	const client = makeApi(event.fetch);
	try {
		const ticket = await client.ticket(event.params.id);
		return { ticket };
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) throw error(404, 'Ticket not found');
		throw err;
	}
}
