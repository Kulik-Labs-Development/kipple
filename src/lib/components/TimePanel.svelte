<script lang="ts">
	import { api, type TimeEntryRow } from '#lib/api-client';
	import { formatDuration, formatStamp } from '#lib/format';

	// The ticket time panel (legacy TimePanel port): totals + start/stop, the
	// manual-entry form, and the completed entries with billable toggle and
	// delete. The running timer is the agent's one timer — the topbar chip
	// renders the same state (lib/timer store); starting/stopping here
	// refreshes the entry list and notifies the page.
	let { ticketId, onChanged }: { ticketId: string; onChanged?: () => void } = $props();

	let entries = $state<TimeEntryRow[]>([]);
	let running = $state<TimeEntryRow | null>(null);
	let now = $state(Date.now());
	let showManual = $state(false);
	let manualDate = $state(new Date().toISOString().slice(0, 16));
	let manualMinutes = $state('30');
	let manualBillable = $state(true);
	let manualNote = $state('');
	let error = $state('');
	let busy = $state(false);

	async function refresh() {
		try {
			const [rows, active] = await Promise.all([
				api.listTime({ ticketId, completed: true }),
				api.activeTime()
			]);
			entries = rows;
			running = active.entry && active.entry.ticketId === ticketId ? active.entry : null;
		} catch {
			// listing is best-effort; the ticket view still works
		}
	}

	// initial load + ticket switch (the panel survives card-to-card clicks)
	$effect(() => {
		void refresh();
	});

	// 1s tick while this ticket's timer is running (legacy TimePanel)
	$effect(() => {
		if (!running) return;
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	async function start() {
		busy = true;
		error = '';
		try {
			running = await api.startTime({ ticketId });
		} catch (err) {
			error = err instanceof Error && err.message ? err.message : 'failed to start timer';
			if (err instanceof Error && err.message.includes('already running')) {
				await refresh();
			}
		} finally {
			busy = false;
		}
	}

	async function stop() {
		busy = true;
		error = '';
		try {
			await api.stopTime();
			running = null;
			await refresh();
			onChanged?.();
		} catch (err) {
			error = err instanceof Error && err.message ? err.message : 'failed to stop timer';
		} finally {
			busy = false;
		}
	}

	async function toggleBillable(entry: TimeEntryRow) {
		try {
			await api.patchTime(entry.id, { billable: !entry.billable });
			await refresh();
		} catch (err) {
			error = err instanceof Error && err.message ? err.message : 'failed to update entry';
		}
	}

	async function remove(entry: TimeEntryRow) {
		error = '';
		try {
			await api.deleteTime(entry.id);
			await refresh();
			onChanged?.();
		} catch (err) {
			error = err instanceof Error && err.message ? err.message : 'failed to delete entry';
		}
	}

	async function addManual(event: Event) {
		event.preventDefault();
		busy = true;
		error = '';
		const minutes = Number(manualMinutes);
		if (!Number.isFinite(minutes) || minutes <= 0) {
			error = 'enter a duration in minutes';
			busy = false;
			return;
		}
		try {
			await api.addTimeEntry({
				ticketId,
				startedAt: new Date(manualDate).toISOString(),
				durationS: Math.round(minutes * 60),
				billable: manualBillable,
				note: manualNote
			});
			showManual = false;
			manualNote = '';
			manualMinutes = '30';
			await refresh();
			onChanged?.();
		} catch (err) {
			error = err instanceof Error && err.message ? err.message : 'failed to add entry';
		} finally {
			busy = false;
		}
	}

	const totalS = $derived(entries.reduce((sum, entry) => sum + (entry.durationS ?? 0), 0));
	const billableS = $derived(
		entries
			.filter((entry) => entry.billable)
			.reduce((sum, entry) => sum + (entry.durationS ?? 0), 0)
	);
	const runningSeconds = $derived(
		running ? Math.max(0, Math.floor((now - new Date(running.startedAt).getTime()) / 1000)) : 0
	);
</script>

<div class="timepanel">
	<div class="tp-bar">
		<span class="tp-label">
			time · <span class="tp-total">{formatDuration(totalS)}</span>
			<span class="tp-bill">({formatDuration(billableS)} billable)</span>
		</span>
		<div class="tp-actions">
			<button class="tp-manual" onclick={() => (showManual = !showManual)}>+ manual</button>
			{#if running}
				<button class="tp-stop" disabled={busy} onclick={() => void stop()}>
					STOP · {formatDuration(runningSeconds)}
				</button>
			{:else}
				<button class="tp-start" disabled={busy} onclick={() => void start()}>
					START TIMER
				</button>
			{/if}
		</div>
	</div>

	{#if error}
		<p class="tp-error">{error}</p>
	{/if}

	{#if showManual}
		<form class="tp-form" onsubmit={(event) => void addManual(event)}>
			<label class="field">
				<span>started</span>
				<input type="datetime-local" bind:value={manualDate} required />
			</label>
			<label class="field">
				<span>minutes</span>
				<input type="number" min="1" bind:value={manualMinutes} required />
			</label>
			<label class="field">
				<span>note</span>
				<input bind:value={manualNote} placeholder="what was the time spent on?" />
			</label>
			<div class="tp-form-end">
				<label class="tp-billable-label">
					<input type="checkbox" bind:checked={manualBillable} />
					billable
				</label>
				<button type="submit" class="tp-submit" disabled={busy}>add entry</button>
			</div>
		</form>
	{/if}

	{#if entries.length > 0}
		<div class="tp-entries">
			{#each entries as entry (entry.id)}
				<div class="tp-row">
					<span class="tp-dur">{formatDuration(entry.durationS ?? 0)}</span>
					<span class="tp-note">{entry.note || entry.agentName || 'time entry'}</span>
					<span class="tp-stamp">{formatStamp(entry.startedAt)}</span>
					<label class="tp-billable-label">
						<input
							type="checkbox"
							checked={entry.billable}
							onchange={() => void toggleBillable(entry)}
						/>
						billable
					</label>
					<button class="tp-del" title="delete entry" onclick={() => void remove(entry)}>✕</button>
				</div>
			{/each}
		</div>
	{/if}
</div>
