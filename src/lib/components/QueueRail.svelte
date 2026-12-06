<script lang="ts">
	import type { ClientRow } from '#lib/api-client';
	import { TICKET_STATUSES, type QueueCounts, type RailSel } from '#lib/queue';

	// Filter rail (the legacy QueuePane rail port): STATUS group +
	// "assigned to me" + CLIENTS group, every row a live count derived
	// from the queue list. The rail IS the filter — one selection at a
	// time; the selected row gets the accent bar.
	let {
		rail,
		onrail,
		counts,
		clients
	}: {
		rail: RailSel;
		onrail: (sel: RailSel) => void;
		counts: QueueCounts;
		clients: ClientRow[];
	} = $props();

	const rows = $derived([
		{
			key: 'all',
			group: 'status',
			label: 'all tickets',
			count: counts.byStatus.all ?? 0,
			selected: rail.kind === 'all',
			select: () => onrail({ kind: 'all' })
		},
		...TICKET_STATUSES.map((status) => ({
			key: `status-${status}`,
			group: undefined,
			label: status,
			count: counts.byStatus[status] ?? 0,
			selected: rail.kind === 'status' && rail.status === status,
			select: () => onrail({ kind: 'status', status })
		})),
		{
			key: 'mine',
			group: undefined,
			label: 'assigned to me',
			count: counts.mine,
			selected: rail.kind === 'mine',
			select: () => onrail({ kind: 'mine' })
		},
		...[...clients]
			.sort((a, b) => a.name.localeCompare(b.name))
			.map((client, i) => ({
				key: `client-${client.id}`,
				group: i === 0 ? 'clients' : undefined,
				label: client.name,
				count: counts.byClient[client.id] ?? 0,
				selected: rail.kind === 'client' && rail.clientId === client.id,
				select: () => onrail({ kind: 'client', clientId: client.id })
			}))
	]);
</script>

<aside class="rail">
	<div class="rail-head">
		<span>queues</span>
		<span>filters</span>
	</div>
	{#each rows as row (row.key)}
		{#if row.group}
			<div class="rail-group">{row.group}</div>
		{/if}
		<button
			class="railrow"
			class:selected={row.selected}
			aria-current={row.selected ? 'true' : undefined}
			onclick={row.select}
		>
			<span class="label">{row.label}</span>
			<span class="count">{row.count}</span>
		</button>
	{/each}
</aside>
