<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import type { PageData } from '../$types';
	import { page } from '$app/state';
import { browser } from '$app/env';

	import {
		api,
		ApiError,
		type SlaConfig,
		type TicketPatch
	} from '#lib/api-client';
	import { formatFileSize, formatStamp } from '#lib/format';
	import { formatRemainingMinutes, slaRemainingMinutes, slaStateClass, slaStateLabel, type SlaState } from '#lib/sla-ui';
	import {
		filterQueue,
		initialsOf,
		overdueCount,
		parseRail,
		queueCounts,
		search as searchStore,
		selectedTicket,
		SORT_LABEL,
		SORT_ORDER,
		sortTickets,
		parseTags,
		statusLedClass,
		TICKET_PRIORITIES,
		TICKET_STATUSES,
		type RailSel,
		type SortMode
	} from '#lib/queue';
	import { toRenderable, textOfHtml } from '#lib/rich';
import { stagedUploads, stagedUploadsList } from '#lib/stagedUploads';
import { refreshActiveTimer } from '#lib/timer';

	import QueueCard from '#lib/components/QueueCard.svelte';
	import QueueRail from '#lib/components/QueueRail.svelte';
	import RichTextEditor from '#lib/components/RichTextEditor.svelte';
import TimePanel from '#lib/components/TimePanel.svelte';

	// F-07 slide-over: the ticket URL is a deep link that renders the queue
	// (same data as /) with the detail as a right-hand panel over it — the
	// legacy WorkspaceView keeps the queue visible while the detail is open.
	let { data }: { data: PageData } = $props();
	const userId = $derived(data.me!.user.id);
	const ticket = $derived(data.ticket);
	const isContact = $derived(data.me?.user.role === 'contact');
	const isStaff = $derived(!isContact);
	const slaConfig = $derived<SlaConfig | null>(data.slaConfig);

	// F-09 staff controls: every field patches /v1/tickets/:id and the page
	// re-loads (the detail, the card, and the rail counts all refresh).
	let patchError = $state('');
	// svelte-ignore state_referenced_locally — draft seeded once from the (now-derived) ticket; edits must not track the reload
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
		// close = back to the queue (the rail selection survives); the explicit
		// close clears the shared selection (legacy :415).
		selectedTicket.set(null);
		const qs = page.url.searchParams.toString();
		goto(`/${qs ? `?${qs}` : ''}`);
	}

	async function deleteTicket() {
	error = '';
	if (!window.confirm('Delete this ticket? It can be recovered from the audit log.')) return;
	try {
		await api.deleteTicket(ticket.id);
		selectedTicket.set(null);
		const qs = page.url.searchParams.toString();
		goto(`/${qs ? `?${qs}` : ''}`);
	} catch (err: unknown) {
		error =
			err instanceof ApiError
				? `Delete failed (${err.status}). Try again.`
				: 'Delete failed. Try again.';
	}
}

let body = $state('');
	// contacts are forced public by the API; the toggle is staff-only
	let kind = $state<'public' | 'internal'>('public');
	let sending = $state(false);
let editorKey = $state(0);
let fileInput: HTMLInputElement | undefined = $state();
	let error = $state('');

	async function send(event: Event) {
		event.preventDefault();
		const text = body.trim();
	if ((!textOfHtml(text) && stagedUploads.readyIds().length === 0) || sending || stagedUploads.inFlight()) return;
		sending = true;
		error = '';
		try {
			const readyIds = stagedUploads.readyIds();
		await api.addUpdate(ticket.id, kind, text, readyIds.length > 0 ? readyIds : undefined);
			body = '';
		stagedUploads.clear();
		editorKey += 1;
		if (fileInput) fileInput.value = '';
			await invalidateAll();
		} catch (err: unknown) {
			error =
				err instanceof ApiError
					? `Reply failed (${err.status}). Try again.`
					: 'Reply failed. Try again.';
		} finally {
			sending = false;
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
					{@const resp = chip(ticket.slaResponseState, ticket.slaResponseDueAt, ticket.slaResponseAt)}
					{@const res = chip(ticket.slaResolveState, ticket.slaResolveDueAt, ticket.slaResolvedAt)}
					<div class="sla-row">
						<span class="sla-chip {resp.cls}">
							<span class="sla-chip-label">response</span>
							<span class="sla-chip-state">{resp.label}</span>
							<span class="sla-chip-due">{resp.due}</span>
						</span>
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
					<div class="rich-text">{#if browser}{@html toRenderable(update.body)}{/if}</div>
					{#if update.attachments.length > 0}
					<div class="update-attachments">
						{#each update.attachments as attachment (attachment.id)}
							<a class="attachment-chip" href="/v1/attachments/{attachment.id}" download>
								<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
								<span class="attachment-name">{attachment.filename} ({formatFileSize(attachment.size)})</span>
							</a>
						{/each}
					</div>
					{/if}
				</div>
			{/each}
			{#if ticket.updates.length === 0}
				<p class="empty">No updates yet.</p>
			{/if}
		</div>

		<form class="composer" onsubmit={send}>
			{#if isStaff}
			<div class="composer-kind">
				<label class="ctl">
					<span class="ctl-label">visible</span>
					<select class="kind-select" bind:value={kind}>
						<option value="public">public reply (email)</option>
						<option value="internal">internal note</option>
					</select>
				</label>
			</div>
			{/if}
			{#key editorKey}
			<RichTextEditor
				placeholder={isStaff && kind === 'internal' ? 'internal note — never emailed' : 'reply — sent to the client by email'}
				onHtmlChange={(html) => (body = html)}
			/>
			{/key}
			{#if $stagedUploadsList.length > 0}
			<div class="staged-strip">
				{#each $stagedUploadsList as upload, index (upload.file.name + '-' + index)}
				<span
					class="staged-chip"
					class:staged-chip-error={upload.status === 'error'}
					title={upload.error ?? upload.file.name}
				>
					<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
					<span class="staged-name">{upload.file.name}</span>
					{#if upload.status === 'staging'}
						<span class="staged-pct">{Math.round((upload.offset / upload.file.size) * 100)}%</span>
					{:else if upload.status === 'ready'}
						<span class="staged-pct">✓</span>
					{:else}
						<span>failed</span>
					{/if}
					<button type="button" class="staged-x" aria-label={`remove ${upload.file.name}`} onclick={() => stagedUploads.removeFile(upload.file)}>×</button>
				</span>
				{/each}
			</div>
			{/if}
			<div class="composer-actions">
				{#if isStaff}
				<button type="button" class="delete-btn" onclick={deleteTicket}>delete</button>
				{:else}
				<span></span>
				{/if}
				<div class="composer-right">
					<input type="file" multiple hidden bind:this={fileInput} onchange={(event) => stagedUploads.addFiles(Array.from((event.currentTarget as HTMLInputElement).files ?? []))} />
					<button type="button" class="attach-btn" onclick={() => fileInput?.click()}>
						<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
						attach
					</button>
					<button type="submit" class="send-btn" disabled={sending || stagedUploads.inFlight() || (!textOfHtml(body) && stagedUploads.readyIds().length === 0)}>
						<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
						{kind === 'internal' ? 'add note' : 'send reply'}
					</button>
				</div>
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
