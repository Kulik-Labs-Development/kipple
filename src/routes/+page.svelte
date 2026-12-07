<!-- Queue home: the card list is the main content; the drawer's queues
tab holds the selection rail only (tweaks #1 revert, 21:27 beat). -->
<script lang="ts">
	import type { PageData } from './$types';

	import QueueList from '#lib/components/QueueList.svelte';

	let { data }: { data: PageData } = $props();
</script>

<QueueList
	tickets={data.tickets}
	clients={data.clients}
	staff={data.staff}
	userId={data.me!.user.id}
	selectedId={null}
	slaEnabled={data.slaEnabled}
/>
