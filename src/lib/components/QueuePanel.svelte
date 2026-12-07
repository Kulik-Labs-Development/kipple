<script lang="ts">
import { goto } from '$app/navigation';
import { page } from '$app/state';

import type { ClientRow, StaffRow, TicketRow } from '#lib/api-client';
import {
	filterQueue,
	overdueCount,
	parseRail,
	queueCounts,
	search as searchStore,
	SORT_LABEL,
	SORT_ORDER,
	sortTickets,
	type RailSel,
	type SortMode
} from '#lib/queue';
import QueueCard from '#lib/components/QueueCard.svelte';
import QueueRail from '#lib/components/QueueRail.svelte';

// The queue panel (tweaks #1): the rail + the card list, stacked,
// rendered once in the sidebar drawer (the old double-sidebar is gone).
// Rail selection stays URL-driven (/?status=… /?client=… /?mine=1) so
// deep links + refresh survive; the topbar search (shared store) narrows
// subject within the selection (legacy behavior).
let {
	tickets,
	clients,
	staff,
	userId,
	selectedId,
	slaEnabled
}: {
	tickets: TicketRow[];
	clients: ClientRow[];
	staff: StaffRow[];
	userId: string;
	selectedId: string | null;
	slaEnabled: boolean;
} = $props();

let rail = $derived(parseRail(page.url.searchParams));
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

const clientNames = $derived(new Map(clients.map((c) => [c.id, c.name])));
const staffNames = $derived(new Map(staff.map((s) => [s.id, s.name])));
const counts = $derived(queueCounts(tickets, userId));
const visible = $derived(filterQueue(tickets, rail, $searchStore, userId));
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
	// The rail selection (query string) survives the ticket switch.
	const qs = page.url.searchParams.toString();
	goto(`/tickets/${id}${qs ? `?${qs}` : ''}`);
}
</script>

<div class="queue queue-in-drawer">
	<QueueRail rail={rail} onrail={selectRail} counts={counts} clients={clients} />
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
			{#each sorted as ticketRow (ticketRow.id)}
				<QueueCard
					ticket={ticketRow}
					clientName={clientNames.get(ticketRow.clientId) ?? 'unknown client'}
					assigneeName={ticketRow.assignedTo ? (staffNames.get(ticketRow.assignedTo) ?? '—') : '—'}
					slaEnabled={slaEnabled}
					selected={ticketRow.id === selectedId}
					onopen={openTicket}
				/>
			{/each}
		{/if}
	</section>
</div>
