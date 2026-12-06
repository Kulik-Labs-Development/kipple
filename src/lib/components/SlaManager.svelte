<script lang="ts">
// SLA settings (legacy SlaManager): the enabled toggle, business hours
// (per-day windows), and the policy list (targets per priority). The
// config prop is refetched by the parent after every mutation, so the
// policy list is always fresh.
import type { SlaConfig, SlaPolicy } from '#lib/api-client';
import { api } from '#lib/api-client';

const DAYS = [
	{ day: 1, label: 'mon' },
	{ day: 2, label: 'tue' },
	{ day: 3, label: 'wed' },
	{ day: 4, label: 'thu' },
	{ day: 5, label: 'fri' },
	{ day: 6, label: 'sat' },
	{ day: 7, label: 'sun' }
] as const;

const PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;

interface DayDraft {
	start: string;
	end: string;
}

function configToDrafts(config: SlaConfig): { timezone: string; days: Record<number, DayDraft> } {
	const days: Record<number, DayDraft> = {};
	for (const { day } of DAYS) days[day] = { start: '', end: '' };
	for (const window of config.businessHours.windows) {
		days[window.day] = { start: window.start, end: window.end };
	}
	return { timezone: config.businessHours.timezone, days };
}

let {
	config,
	onChanged,
	onClose,
	embedded = false
}: {
	config: SlaConfig;
	onChanged: () => void;
	onClose: () => void;
	embedded?: boolean;
} = $props();

// svelte-ignore state_referenced_locally — drafts seeded once from the
// config prop (legacy useState shape); in-progress edits must not be
// clobbered by a tracking reference
let enabled = $state(config.enabled);
// svelte-ignore state_referenced_locally
let hours = $state(configToDrafts(config));
// policies come straight from the config prop: every mutation triggers the
// parent to refetch, so the list is always fresh
const policies = $derived(config.policies);
let draftName = $state('');
let draftTargets = $state<Record<string, string>>(() => {
	const base: Record<string, string> = {};
	for (const priority of PRIORITIES) {
		base[`response-${priority}`] = '120';
		base[`resolve-${priority}`] = '480';
	}
	return base;
});
let error = $state<string | null>(null);
let saving = $state(false);

async function run(action: () => Promise<void>): Promise<void> {
	error = null;
	saving = true;
	try {
		await action();
		onChanged();
	} catch (err) {
		error = err instanceof Error ? err.message : 'SLA save failed';
	} finally {
		saving = false;
	}
}

function toggleEnabled(): void {
	const next = !enabled;
	enabled = next;
	void run(async () => {
		await api.slaSetEnabled(next);
	});
}

function saveBusinessHours(): void {
	const windows = DAYS.flatMap(({ day, label }) => {
		const draft = hours.days[day];
		if (!draft.start || !draft.end) return [];
		if (draft.start >= draft.end) throw new Error(`${label}: start must be before end`);
		return [{ day, start: draft.start, end: draft.end }];
	});
	if (windows.length === 0) {
		error = 'at least one business day is required';
		return;
	}
	void run(async () => {
		await api.slaSetBusinessHours({ timezone: hours.timezone.trim() || 'UTC', windows });
	});
}

function createPolicy(): void {
	const name = draftName.trim();
	if (!name) {
		error = 'policy name is required';
		return;
	}
	const targets = {
		responseMinutes: {} as Record<(typeof PRIORITIES)[number], number>,
		resolveMinutes: {} as Record<(typeof PRIORITIES)[number], number>
	};
	for (const priority of PRIORITIES) {
		const response = Number(draftTargets[`response-${priority}`]);
		const resolve = Number(draftTargets[`resolve-${priority}`]);
		if (!Number.isInteger(response) || response < 5)
			throw new Error(`response (${priority}) must be >= 5 minutes`);
		if (!Number.isInteger(resolve) || resolve < 5)
			throw new Error(`resolve (${priority}) must be >= 5 minutes`);
		targets.responseMinutes[priority] = response;
		targets.resolveMinutes[priority] = resolve;
	}
	void run(async () => {
		await api.slaCreatePolicy({ name, targets });
		draftName = '';
	});
}

function setDefault(policy: SlaPolicy): void {
	if (policy.isDefault) return;
	void run(async () => {
		await api.slaPatchPolicy(policy.id, { isDefault: true });
	});
}

function removePolicy(policy: SlaPolicy): void {
	if (!window.confirm(`Delete policy "${policy.name}"?`)) return;
	void run(async () => {
		await api.slaDeletePolicy(policy.id);
	});
}

function setDay(day: number, field: 'start' | 'end', value: string): void {
	hours = {
		...hours,
		days: {
			...hours.days,
			[day]: { ...hours.days[day], [field]: value }
		}
	};
}
</script>

<div
	class:mgmt={embedded}
	class:modal-scrim={!embedded}
	onmousedown={embedded ? undefined : onClose}
>
	<div
		class:mgmt-scroll={embedded}
		class:users-modal={!embedded}
		onmousedown={embedded ? undefined : (event) => event.stopPropagation()}
	>
		<header class="mgmt-header">
			<div class="mgmt-head">SLA</div>
			<div class="m-row">
				<button
					class="sla-toggle"
					class:sla-toggle-on={enabled}
					class:sla-toggle-off={!enabled}
					disabled={saving}
					onclick={toggleEnabled}
				>
					{enabled ? 'enabled' : 'disabled'}
				</button>
				<button class="m-btn-dim" onclick={onClose}>close</button>
			</div>
		</header>

		<div class="mgmt-body-20">
			{#if error}
				<div class="mgmt-error">{error}</div>
			{/if}

			<section class="m-stack-8">
				<div class="m-row-between">
					<h2 class="settings-h2">business hours</h2>
					<label class="m-label-xs">
						timezone
						<input
							bind:value={hours.timezone}
							class="m-input"
							placeholder="Europe/Berlin"
						/>
					</label>
				</div>
				<div class="m-stack-1">
					{#each DAYS as { day, label } (day)}
						<div class="m-row m-xs">
							<span class="sla-day-label">{label}</span>
							<input
								type="time"
								value={hours.days[day].start}
								class="m-input"
								onchange={(event) =>
									setDay(day, 'start', (event.currentTarget as HTMLInputElement).value)}
							/>
							<span class="mgmt-note">→</span>
							<input
								type="time"
								value={hours.days[day].end}
								class="m-input"
								onchange={(event) =>
									setDay(day, 'end', (event.currentTarget as HTMLInputElement).value)}
							/>
						</div>
					{/each}
				</div>
				<button class="m-btn" disabled={saving} onclick={saveBusinessHours}>
					save business hours
				</button>
			</section>

			<section class="m-stack-8">
				<h2 class="settings-h2">policies ({policies.length})</h2>
				{#if policies.length === 0}
					<p class="mgmt-note">
						No policies yet. SLA stays off until a default policy exists.
					</p>
				{:else}
					<ul class="sla-policy-list">
						{#each policies as policy (policy.id)}
							<li class="sla-policy-row">
								<button
									class="sla-radio"
									class:active={policy.isDefault}
									disabled={policy.isDefault || saving}
									title={policy.isDefault ? 'default policy' : 'make default'}
									aria-label={policy.isDefault ? 'default policy' : 'make default'}
									onclick={() => setDefault(policy)}
								></button>
								<span class="sla-policy-name">
									{policy.name}
									{#if policy.isDefault}
										<span class="sla-policy-default">(default)</span>
									{/if}
								</span>
								<span class="sla-policy-targets">
									{PRIORITIES.map(
										(priority) =>
											`${priority.slice(0, 1)} ${policy.targets.responseMinutes[priority]}/${policy.targets.resolveMinutes[priority]}`,
									).join(' · ')}
								</span>
								<button
									class="m-btn-dim"
									disabled={saving}
									onclick={() => removePolicy(policy)}
								>
									del
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="m-stack-8">
				<h2 class="settings-h2">new policy</h2>
				<div class="m-row">
					<input bind:value={draftName} placeholder="name" class="m-input w48" />
					<span class="mgmt-note">targets (business minutes, response/resolve)</span>
				</div>
				<div class="sla-grid">
					<span></span>
					{#each PRIORITIES as priority (priority)}
						<span class="sla-grid-cell">{priority}</span>
					{/each}
					<span class="sla-grid-cell-side">response</span>
					{#each PRIORITIES as priority (priority)}
						<input
							value={draftTargets[`response-${priority}`]}
							class="m-input sla-tabular"
							onchange={(event) =>
								(draftTargets = {
									...draftTargets,
									[`response-${priority}`]: (event.currentTarget as HTMLInputElement)
										.value
								})}
						/>
					{/each}
					<span class="sla-grid-cell-side">resolve</span>
					{#each PRIORITIES as priority (priority)}
						<input
							value={draftTargets[`resolve-${priority}`]}
							class="m-input sla-tabular"
							onchange={(event) =>
								(draftTargets = {
									...draftTargets,
									[`resolve-${priority}`]: (event.currentTarget as HTMLInputElement)
										.value
								})}
						/>
					{/each}
				</div>
				<button class="m-btn" disabled={saving} onclick={createPolicy}>add policy</button>
			</section>
		</div>
	</div>
</div>
