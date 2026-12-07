<script lang="ts">
	import { api, type ClientRow, type StaffRow, type TimeEntryRow, type TimeFilters } from '#lib/api-client';
	import { formatDuration, formatStamp } from '#lib/format';
	import { activeTimer, refreshActiveTimer } from '#lib/timer';

	let { clients, staff }: { clients: ClientRow[]; staff: StaffRow[]; } = $props();

	let entries = $state<TimeEntryRow[]>([]);
	let now = $state(Date.now());
	let error = $state('');
	let busy = $state(false);

	let agentFilter = $state('');
	let clientFilter = $state('');
	let billableFilter = $state('');

	let showManual = $state(false);
	let manualDate = $state(new Date().toISOString().slice(0, 16));
	let manualMinutes = $state('30');
	let manualClientId = $state('');
	let manualBillable = $state(true);
	let manualNote = $state('');

	let timerClientId = $state('');
	let timerBillable = $state(true);

	const running = $derived($activeTimer.entry);
	const noTicketTimer = $derived(running && !running.ticketId ? running : null);
	const ticketTimer = $derived(running && running.ticketId ? running : null);
	const runningSeconds = $derived(noTicketTimer ? Math.max(0, Math.floor((now - new Date(noTicketTimer.startedAt).getTime()) / 1000)) : 0);

	function clientName(id: string | null): string {
		if (!id) return 'internal';
		return clients.find((c) => c.id === id)?.name ?? id;
	}

	async function refresh(): Promise<void> {
		const filters: TimeFilters = {};
		if (agentFilter) filters.agentId = agentFilter;
		if (clientFilter === '__internal') filters.noTicket = true;
		else if (clientFilter) filters.clientId = clientFilter;
		if (billableFilter) filters.billable = billableFilter === 'true';
		try {
			entries = await api.listTime(filters);
		} catch {
			entries = [];
		}
	}

	$effect(() => {
		void refresh();
	});

	$effect(() => {
		if (!noTicketTimer) return;
		now = Date.now();
		const tick = setInterval(() => {
			now = Date.now();
		}, 1000);
		return () => clearInterval(tick);
	});

	async function startNoTicket(): Promise<void> {
		busy = true;
		error = '';
		try {
			await api.startTime({ clientId: timerClientId || null, billable: timerBillable });
			await refreshActiveTimer();
		} catch (err) {
			error = err instanceof Error ? err.message : 'could not start the timer';
		}
		busy = false;
	}

	async function stopNoTicket(): Promise<void> {
		busy = true;
		error = '';
		try {
			await api.stopTime();
			await refreshActiveTimer();
			await refresh();
		} catch (err) {
			error = err instanceof Error ? err.message : 'could not stop the timer';
		}
		busy = false;
	}

	async function addManual(event: Event): Promise<void> {
		event.preventDefault();
		const minutes = Number(manualMinutes);
		if (!Number.isFinite(minutes) || minutes <= 0) {
			error = 'enter a duration in minutes';
			return;
		}
		busy = true;
		error = '';
		try {
			await api.addTimeEntry({
				clientId: manualClientId || null,
				startedAt: new Date(manualDate).toISOString(),
				durationS: Math.round(minutes * 60),
				billable: manualBillable,
				note: manualNote
			});
			showManual = false;
			manualNote = '';
			manualMinutes = '30';
			manualClientId = '';
			await refresh();
		} catch (err) {
			error = err instanceof Error ? err.message : 'could not add the entry';
		}
		busy = false;
	}

	async function toggleBillable(entry: TimeEntryRow): Promise<void> {
		await api.patchTime(entry.id, { billable: !entry.billable });
		await refresh();
	}

	async function remove(entry: TimeEntryRow): Promise<void> {
		await api.deleteTime(entry.id);
		await refresh();
	}
</script>

<div class="time-section">
	<div class="ts-filters">
		<select class="ts-select" bind:value={agentFilter}>
			<option value="">all agents</option>
			{#each staff as member (member.id)}
				<option value={member.id}>{member.name}</option>
			{/each}
		</select>
		<select class="ts-select" bind:value={clientFilter}>
			<option value="">all clients</option>
			{#each clients as client (client.id)}
				<option value={client.id}>{client.name}</option>
			{/each}
			<option value="__internal">internal (no ticket)</option>
		</select>
		<select class="ts-select" bind:value={billableFilter}>
			<option value="">all entries</option>
			<option value="true">billable</option>
			<option value="false">non-billable</option>
		</select>
	</div>
	<div class="ts-timer">
		{#if ticketTimer}
			<span class="ts-dim">ticket timer running — stop it from the ticket or the topbar</span>
		{:else if noTicketTimer}
			<button class="ts-stop" disabled={busy} onclick={() => void stopNoTicket()}>STOP · {formatDuration(runningSeconds)}</button>
		{:else}
			<button class="ts-start" disabled={busy} onclick={() => void startNoTicket()}>START TIMER</button>
			<select class="ts-select" bind:value={timerClientId}>
				<option value="">no client (internal)</option>
				{#each clients as client (client.id)}
					<option value={client.id}>{client.name}</option>
				{/each}
			</select>
			<label class="ts-billable-label"><input type="checkbox" bind:checked={timerBillable} /> billable</label>
		{/if}
		<button class="ts-manual" onclick={() => (showManual = !showManual)}>+ manual entry</button>
	</div>
	{#if showManual}
		<form class="ts-form" onsubmit={(event) => void addManual(event)}>
			<label class="field"><span>started</span><input type="datetime-local" bind:value={manualDate} required /></label>
			<label class="field"><span>minutes</span><input type="number" min="1" bind:value={manualMinutes} /></label>
			<label class="field"><span>client</span>
				<select bind:value={manualClientId}>
					<option value="">no client (internal)</option>
					{#each clients as client (client.id)}
						<option value={client.id}>{client.name}</option>
					{/each}
				</select>
			</label>
			<label class="field"><span>note</span><input type="text" placeholder="what was the time spent on?" bind:value={manualNote} /></label>
			<div class="ts-form-end">
				<label class="ts-billable-label"><input type="checkbox" bind:checked={manualBillable} /> billable</label>
				<button class="ts-submit" type="submit" disabled={busy}>add entry</button>
			</div>
		</form>
	{/if}
	{#if error}
		<p class="ts-error">{error}</p>
	{/if}
	<div class="ts-rows">
		{#each entries as entry (entry.id)}
			<div class="ts-row" title={entry.note}>
				<span class="ts-dur">{entry.durationS === null ? '· running' : formatDuration(entry.durationS)}</span>
				<span class="ts-who">{entry.agentName ?? 'unknown'}</span>
				<span class="ts-client">{clientName(entry.clientId)}</span>
				<span class="ts-stamp">{formatStamp(entry.startedAt)}</span>
				<input type="checkbox" checked={entry.billable} onchange={() => void toggleBillable(entry)} />
				<button class="ts-del" title="delete entry" onclick={() => void remove(entry)}>✕</button>
			</div>
		{:else}
			<p class="ts-empty">no time entries</p>
		{/each}
	</div>
</div>
