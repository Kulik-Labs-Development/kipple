<script lang="ts">
// Clients page (legacy view === 'clients'): the client list + per-client
// portal branding + self-registration, reached from the drawer's
// clients / self-registration items (both land here, legacy behavior).
import { goto, invalidateAll } from '$app/navigation';
import type { PageData } from '../$types';
import ClientManager from '$lib/components/ClientManager.svelte';

let { data }: { data: PageData } = $props();
void data;

function close(): void {
	// Legacy: back to the queue view.
	void goto('/');
}
</script>

<ClientManager onSaved={() => void invalidateAll()} onClose={close} />
