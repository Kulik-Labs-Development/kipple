<script lang="ts">
// Clients page (legacy view === 'clients'): the client list + per-client
// portal branding + self-registration, reached from the drawer's
// clients / self-registration items (both land here, legacy behavior).
import { goto, invalidateAll } from '$app/navigation';
import type { PageData } from '../$types';
import ClientManager from '$lib/components/ClientManager.svelte';
import { selectedTicket } from '$lib/queue';
import { get } from 'svelte/store';

let { data }: { data: PageData } = $props();
void data;

function close(): void {
	// Legacy: back to the queue view - the open ticket survives
	// (setView('tickets') kept selectedId, so the slide-over reopens
	// over the queue).
	const id = get(selectedTicket);
	void goto(id ? `/tickets/${id}` : '/');
}
</script>

<ClientManager onSaved={() => void invalidateAll()} onClose={close} />
