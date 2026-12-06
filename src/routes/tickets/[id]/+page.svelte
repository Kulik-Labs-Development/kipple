<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import type { PageData } from '../$types';
	import { page } from '$app/state';

	import {
		api,
		ApiError,
		type SlaConfig,
		type TicketPatch
	} from '$lib/api-client';
	import { formatStamp } from '$lib/format';
	import { formatRemainingMinutes, slaRemainingMinutes, slaStateClass, slaStateLabel, type SlaState } from '$lib/sla-ui';
	import {
		filterQueue,
		initialsOf,
		overdueCount,
		parseRail,
		queueCounts,
		search as searchStore,
		SORT_LABEL,
		SORT_ORDER,
		sortTickets,
		parseTags,
		statusLedClass,
		TICKET_PRIORITIES,
		TICKET_STATUSES,
		type RailSel,
		type SortMode
	} from '$lib/queue';
	import { refreshActiveTimer } from '$lib/timer';

	import QueueCard from '$lib/components/QueueCard.svelte';
	import QueueRail from '$lib/components/QueueRail.svelte';
	import TimePanel from '$lib/components/TimePanel.svelte';

	// F-07 slide-over: the ticket URL is a deep link that renders the queue
	// (same data as /) with the detail as a right-hand panel over it — the
	// legacy WorkspaceView keeps the queue visible while the detail is open.
	let { data }: { data: PageData } = $props();
	const userId = data.me!.user.id;
	const ticket = data.ticket;
	const isContact = data.me?.user.role === 'contact';
	const isStaff = !isContact;
	const slaConfig = $derived<SlaConfig | null>(data.slaConfig);

	// F-09 staff controls: every field patches /v1/tickets/:id and the page
	// re-loads (the detail, the card, and the rail counts all refresh).
	let patchError = $state('');
	let tagsDraft = $state(ticket.tags.join(', '));

	async function patchTicket(patch: TicketPatch) {
		patchError = '';
		try {
			await api.patchTicket(ticket.id, patch);
			await invalidateAll();
		} catch {
			patchError = 'Update failed. Try again.';
		}
	}

	function commitTags() {
		const tags = parseTags(tagsDraft);
		if (tags.join(',') !== ticket.tags.join(',')) {
			void patchTicket({ tags });
		}
	}

	async function onTimeChanged() {
		await invalidateAll();
		await refreshActiveTimer();
	}

	function chip(
		state: string | null,
		dueAt: string | null,
		doneAt: string | null
	): { cls: string; label: string; due: string } {
		const s = (state ?? 'pending') as SlaState;
		const settled = s === 'met' || s === 'breached';
		const remaining = slaConfig ? slaRemainingMinutes(dueAt, slaConfig.businessHours) : null;
		return {
			cls: slaStateClass(s),
			label: slaStateLabel(s),
			due:
				settled && doneAt
					? `done ${formatStamp(doneAt)}`
					: dueAt
						? `due ${formatStamp(dueAt)}${
								remaining !== null ? ` · ${formatRemainingMinutes(remaining)} left` : ''
							}`
						: 'no target'
		};
	}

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
		// The rail selection (query string) survives the ticket switch.
		const qs = page.url.searchParams.toString();
		goto(`/tickets/${id}${qs ? `?${qs}` : ''}`);
	}

	function closeDetail() {
		// close = back to the queue (the rail selection survives)
		const qs = page.url.searchParams.toString();
		goto(`/${qs ? `?${qs}` : ''}`);
	}

	let body = $state('');
	// contacts are forced public by the API; the toggle is staff-only
	let kind = $state<'public' | 'internal'>('public');
	let busy = $state(false);
	let error = $state('');

	async function send(event: Event) {
		event.preventDefault();
		if (body.trim().length === 0) return;
		busy = true;
		error = '';
		try {
			await api.addUpdate(ticket.id, kind, body.trim());
			body = '';
			await invalidateAll();
		} catch (err: unknown) {
			error =
				err instanceof ApiError
					? `Reply failed (${err.status}). Try again.`
					: 'Reply failed. Try again.';
		} finally {
			busy = false;
		}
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
			{#each sorted as ticketRow (ticketRow.id)}
				<QueueCard
					ticket={ticketRow}
					clientName={clientNames.get(ticketRow.clientId) ?? 'unknown client'}
					assigneeName={ticketRow.assignedTo ? (staffNames.get(ticketRow.assignedTo) ?? '—') : '—'}
					slaEnabled={data.slaEnabled}
					selected={ticketRow.id === ticket.id}
					onopen={openTicket}
				/>
			{/each}
		{/if}
	</section>
	<aside class="detail-panel">
		<div class="detail-headwrap">
			<div class="detail-head-row">
				<span class="detail-led">
					<span class="dled {statusLedClass(ticket.status)}"></span>
					<span class="dnum">#{ticket.number}</span>
				</span>
				<h1 class="detail-subject">{ticket.subject}</h1>
				<button class="detail-close" aria-label="Close ticket detail" onclick={closeDetail}>
					close
				</button>
			</div>
			<p class="meta">
				<span>{ticket.clientName ?? 'unknown client'}</span>
				{#if ticket.alias}
					<span>·</span>
					<span class="tabular">{ticket.alias}</span>
				{/if}
				<span>·</span>
				<span class="tabular">opened {formatStamp(ticket.createdAt)}</span>
				{#each ticket.tags as tag}
					<span class="chip">{tag}</span>
				{/each}
				<span class="prio pr-{ticket.priority}">{ticket.priority}</span>
			</p>
			{#if isStaff}
				<div class="controls">
					<label class="ctl">
						<span class="ctl-label">status</span>
						<select
							value={ticket.status}
							onchange={(event) =>
								void patchTicket({ status: (event.currentTarget as HTMLSelectElement).value })}
						>
							{#each TICKET_STATUSES as status (status)}
								<option value={status}>{status}</option>
							{/each}
						</select>
					</label>
					{#if ticket.status === 'hold'}
						<label class="ctl">
							<span class="ctl-label">waiting on</span>
							<select
								value={ticket.holdOn ?? 'client'}
								onchange={(event) =>
									void patchTicket({ holdOn: (event.currentTarget as HTMLSelectElement).value })}
							>
								<option value="client">client</option>
								<option value="vendor">vendor</option>
							</select>
						</label>
						<span class="hold-since">
							on hold since {ticket.holdSince ? formatStamp(ticket.holdSince) : 'unknown'}
							{#if ticket.holdAutoCloseAt}
								· auto-closes {formatStamp(ticket.holdAutoCloseAt)}
							{/if}
						</span>
					{/if}
					<label class="ctl">
						<span class="ctl-label">priority</span>
						<select
							value={ticket.priority}
							onchange={(event) =>
								void patchTicket({ priority: (event.currentTarget as HTMLSelectElement).value })}
						>
							{#each TICKET_PRIORITIES as priority (priority)}
								<option value={priority}>{priority}</option>
							{/each}
						</select>
					</label>
					<label class="ctl">
						<span class="ctl-label">assignee</span>
						<select
							value={ticket.assignedTo ?? ''}
							onchange={(event) =>
								void patchTicket({
									assignedTo: (event.currentTarget as HTMLSelectElement).value || null
								})}
						>
							<option value="">unassigned</option>
							{#each data.staff as user (user.id)}
								<option value={user.id}>{user.name}</option>
							{/each}
						</select>
					</label>
					<label class="ctl">
						<span class="ctl-label">tags</span>
						<input
							class="tags"
							bind:value={tagsDraft}
							onblur={() => commitTags()}
							onkeydown={(event) => {
								if (event.key === 'Enter') {
									event.preventDefault();
									commitTags();
								}
							}}
							placeholder="comma, separated"
						/>
					</label>
				</div>
				{#if slaConfig?.enabled && (ticket.slaResponseDueAt || ticket.slaResolveDueAt)}
					<div class="sla-row">
						{@const resp = chip(ticket.slaResponseState, ticket.slaResponseDueAt, ticket.slaResponseAt)}
						<span class="sla-chip {resp.cls}">
							<span class="sla-chip-label">response</span>
							<span class="sla-chip-state">{resp.label}</span>
							<span class="sla-chip-due">{resp.due}</span>
						</span>
						{@const res = chip(ticket.slaResolveState, ticket.slaResolveDueAt, ticket.slaResolvedAt)}
						<span class="sla-chip {res.cls}">
							<span class="sla-chip-label">resolve</span>
							<span class="sla-chip-state">{res.label}</span>
							<span class="sla-chip-due">{res.due}</span>
						</span>
						{#if ticket.status !== 'closed' && ticket.status !== 'deleted'}
							<label class="ctl">
								<span class="ctl-label">policy</span>
								<select
									value={ticket.slaPolicyId ?? ''}
									onchange={(event) =>
										void patchTicket({
											slaPolicyId: (event.currentTarget as HTMLSelectElement).value || null
										})}
								>
									<option value="">inherited</option>
									{#each slaConfig.policies as policy (policy.id)}
										<option value={policy.id}>
											{policy.name}{policy.isDefault ? ' (default)' : ''}
										</option>
									{/each}
								</select>
							</label>
						{/if}
					</div>
				{/if}
				{#if patchError}
					<p class="err">{patchError}</p>
				{/if}
			{/if}
		</div>

		<div class="thread detail-scroll">
			{#each ticket.updates as update (update.id)}
				<div class="update" class:internal={update.kind === 'internal'}>
					<div class="update-head">
						<span class="update-stamp">[{formatStamp(update.createdAt)}]</span>
						<span class="update-author">
							{#if update.authorId && update.authorImage}
								<img
									class="update-avatar"
									src="/v1/users/{update.authorId}/avatar"
									alt=""
									onerror={(event) =>
										((event.currentTarget as HTMLElement).style.display = 'none')}
								/>
							{:else}
								<span class="update-avatar">{initialsOf(update.authorName ?? 'system')}</span>
							{/if}
							{update.authorName ?? 'system'}
						</span>
						{#if update.kind === 'internal'}
							<span class="kind">internal note</span>
						{:else}
							<span class="kind-public">{update.kind}</span>
						{/if}
					</div>
					<div class="rich-text">{update.body}</div>
				</div>
			{/each}
			{#if ticket.updates.length === 0}
				<p class="empty">No updates yet.</p>
			{/if}
		</div>

		<form class="composer" onsubmit={send}>
			<textarea bind:value={body} placeholder="Write an update…" required></textarea>
			<div class="composer-bar">
				{#if !isContact}
					<select bind:value={kind}>
						<option value="public">public reply</option>
						<option value="internal">internal note</option>
					</select>
				{:else}
					<span class="meta">public reply</span>
				{/if}
				<button class="submit" disabled={busy || body.trim().length === 0}>
					{busy ? 'sending…' : 'send'}
				</button>
			</div>
			{#if error}
				<p class="err">{error}</p>
			{/if}
		</form>
		{#if isStaff}
			<TimePanel ticketId={ticket.id} onChanged={() => void onTimeChanged()} />
		{/if}
	</aside>
</div>
