<script lang="ts">
	import { goto } from '$app/navigation';
	import type { PageData } from './$types';
	import { page } from '$app/state';

	import QueueCard from '$lib/components/QueueCard.svelte';
	import QueueRail from '$lib/components/QueueRail.svelte';
	import {
		filterQueue,
		overdueCount,
		queueCounts,
		search as searchStore,
		SORT_LABEL,
		SORT_ORDER,
		sortTickets,
		TICKET_STATUSES,
		type RailSel,
		type SortMode
	} from '$lib/queue';

	let { data }: { data: PageData } = $props();
	const userId = data.me!.user.id;

	// The rail selection is URL-driven (/?status=open, /?client=…,
	// /?mine=1) so deep links + refresh survive; clicking a row
	// navigates. The topbar search (shared store) narrows subject
	// within the selection (legacy behavior).
	function parseRail(params: URLSearchParams): RailSel {
		const status = params.get('status');
		if (status && (TICKET_STATUSES as readonly string[]).includes(status)) {
			return { kind: 'status', status };
		}
		const clientId = params.get('client');
		if (clientId) return { kind: 'client', clientId };
		if (params.get('mine') === '1') return { kind: 'mine' };
		return { kind: 'all' };
	}

	let rail = $state<RailSel>(() => parseRail(page.url.searchParams));
	let sort = $state<SortMode>('recent');

	const railHref = (sel: RailSel): string => {
		if (sel.kind === 'status') return `/?status=${sel.status}`;
		if (sel.kind === 'client') return `/?client=${encodeURIComponent(sel.clientId)}`;
		if (sel.kind === 'mine') return '/?mine=1';
		return '/';
	};

	function selectRail(sel: RailSel) {
		// navigate only when the selection changes (no history spam)
		if (JSON.stringify(sel) !== JSON.stringify(rail)) goto(railHref(sel));
	}

	const clientNames = $derived(new Map(data.clients.map((c) => [c.id, c.name])));
	const staffNames = $derived(new Map(data.staff.map((s) => [s.id, s.name])));
	const counts = $derived(queueCounts(data.tickets, userId));
	const visible = $derived(filterQueue(data.tickets, rail, $searchStore, userId));
	const overdue = $derived(overdueCount(visible));
	const sorted = $derived(sortTickets(visible, sort));

	function headLabel(): string {
		if (rail.kind === 'status') return rail.status;
		if (rail.kind === 'mine') return 'assigned to me';
		if (rail.kind === 'client') return clientNames.get(rail.clientId) ?? 'unknown client';
		return 'all tickets';
	}

	function cycleSort() {
		sort = SORT_ORDER[(SORT_ORDER.indexOf(sort) + 1) % SORT_ORDER.length];
	}

	function openTicket(id: string) {
		goto(`/tickets/${id}`);
	}
</script>

<div class="queue">
	<QueueRail rail={rail} onrail={selectRail} counts={counts} clients={data.clients} />
	<section class="queue-main">
		<div class="queue-head">
			<h1>{headLabel()}</h1>
			<span class="queue-n">{visible.length} tickets</span>
			{#if overdue > 0}
				<span class="queue-overdue">· {overdue} overdue</span>
			{/if}
			<button class="queue-sort" title="sort" onclick={cycleSort}>
				sort · <b>{SORT_LABEL[sort]}</b>
			</button>
		</div>
		<div class="queue-rule"></div>
		{#if sorted.length === 0}
			<div class="queue-empty">
				<div class="queue-empty-head">queue</div>
				<p>No tickets. The board is clean.</p>
			</div>
		{:else}
			{#each sorted as ticket (ticket.id)}
				<QueueCard
					ticket={ticket}
					clientName={clientNames.get(ticket.clientId) ?? 'unknown client'}
					assigneeName={
						ticket.assignedTo ? (staffNames.get(ticket.assignedTo) ?? '—') : '—'
					}
					slaEnabled={data.slaEnabled}
					onopen={openTicket}
				/>
			{/each}
		{/if}
	</section>
</div>
