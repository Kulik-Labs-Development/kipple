<script lang="ts">
// Hold states (legacy HoldsManager): auto-close after N calendar days +
// the optional pre-close warning window (feeds the rule engine — nothing
// sends by itself). Blank = off.
import { onMount } from 'svelte';
import { api } from '$lib/api-client';

let {
	onClose,
	embedded = false
}: {
	onClose: () => void;
	embedded?: boolean;
} = $props();

let autoCloseDays = $state('');
let warnDays = $state('');
let busy = $state(false);
let error = $state<string | null>(null);

onMount(() => {
	api
		.holdSettings()
		.then((s) => {
			autoCloseDays = s.autoCloseDays === null ? '' : String(s.autoCloseDays);
			warnDays = s.warnDays === null ? '' : String(s.warnDays);
		})
		.catch((err: unknown) => {
			error = err instanceof Error ? err.message : 'failed to load hold settings';
		});
});

async function save(): Promise<void> {
	busy = true;
	error = null;
	try {
		const auto = autoCloseDays.trim() === '' ? null : Number(autoCloseDays);
		const warn = warnDays.trim() === '' ? null : Number(warnDays);
		if (auto !== null && (!Number.isInteger(auto) || auto < 1 || auto > 365)) {
			throw new Error('auto-close days must be a whole number between 1 and 365');
		}
		if (warn !== null && (!Number.isInteger(warn) || warn < 1 || warn > 364)) {
			throw new Error('warning days must be a whole number between 1 and 364');
		}
		await api.patchHoldSettings({ autoCloseDays: auto, warnDays: warn });
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to save hold settings';
	} finally {
		busy = false;
	}
}
</script>

<div
	class:mgmt={embedded}
	class:modal-scrim={!embedded}
	onmousedown={embedded ? undefined : onClose}
>
	<div
		class:mgmt-scroll={embedded}
		class:defaults-modal={!embedded}
		onmousedown={embedded ? undefined : (event) => event.stopPropagation()}
	>
		<header class="mgmt-header">
			<div class="mgmt-head">hold states</div>
			<button class="m-btn-dim" onclick={onClose}>close</button>
		</header>

		{#if error}
			<div class="mgmt-alert mgmt-alert-error">{error}</div>
		{/if}

		<div class="mgmt-body">
			<p class="mgmt-note">
				Tickets put on hold (waiting on the client or a vendor) auto-close after a fixed
				number of calendar days, with an optional pre-close warning. The warning can feed a
				rule that emails the client (templates + rules — nothing sends by itself). Leave a
				field blank to turn that part off.
			</p>
			<div class="m-row">
				<span class="m-field-label-w32">auto-close after (days)</span>
				<input
					type="number"
					min={1}
					max={365}
					bind:value={autoCloseDays}
					placeholder="off"
					class="m-input w24"
				/>
			</div>
			<div class="m-row">
				<span class="m-field-label-w32">warn (days before)</span>
				<input
					type="number"
					min={1}
					max={364}
					bind:value={warnDays}
					placeholder="off"
					class="m-input w24"
				/>
			</div>
			<div class="m-row-end">
				<button class="m-btn" disabled={busy} onclick={() => void save()}>save</button>
			</div>
		</div>
	</div>
</div>
