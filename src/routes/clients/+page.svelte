<script lang="ts">
// Clients page (legacy view === 'clients'): the client list + per-client
// portal branding + self-registration, reached from the drawer's
// clients / self-registration items (both land here, legacy behavior).
import { goto, invalidateAll } from '$app/navigation';
import ClientManager from '#lib/components/ClientManager.svelte';
import { selectedTicket } from '#lib/queue';
import { get } from 'svelte/store';

// No page data is consumed: the manager fetches its own rows.

function close(): void {
	// Legacy: back to the queue view - the open ticket survives
	// (setView('tickets') kept selectedId, so the slide-over reopens
	// over the queue).
	const id = get(selectedTicket);
	void goto(id ? `/tickets/${id}` : '/');
}
</script>

<ClientManager onSaved={() => void invalidateAll()} onClose={close} />
