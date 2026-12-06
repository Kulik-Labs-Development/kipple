<script lang="ts">
// Webhooks manager (legacy WebhooksManager, superuser). Inbound:
// per-source enable + the full vendor URL + secret rotation + the default
// client inbound tickets land on. Outbound: hook CRUD, event
// subscription, test ping, delivery log (preview-only payload) with manual
// retry.
import { onDestroy, onMount } from 'svelte';
import {
	api,
	type ClientRow,
	type InboundSourceView,
	type WebhookDeliveryView,
	type WebhookView
} from '#lib/api-client';
import { RULE_EVENTS } from '#lib/shared/schemas';

let {
	clients,
	onClose,
	embedded = false
}: {
	clients: ClientRow[];
	onClose: () => void;
	embedded?: boolean;
} = $props();

let inbound = $state<InboundSourceView[] | null>(null);
let defaultClientId = $state<string | null>(null);
let hooks = $state<WebhookView[] | null>(null);
let newUrl = $state('');
let newEvents = $state<string[]>(['ticket.created']);
let expandedId = $state<string | null>(null);
let deliveries = $state<WebhookDeliveryView[] | null>(null);
let copied = $state<string | null>(null);
let busy = $state(false);
let error = $state<string | null>(null);
let notice = $state<string | null>(null);
let pollTimer: ReturnType<typeof setInterval> | undefined;

const SOURCE_LABELS: Record<string, string> = {
	prtg: 'PRTG',
	zabbix: 'Zabbix',
	watcher: 'Watcher',
	uptimerobot: 'UptimeRobot',
	kuma: 'Uptime Kuma',
	onlineornot: 'OnlineOrNot',
	custom: 'Custom'
};

function statusChipClass(status: string | null): string {
	if (status === 'sent') return 'chip-ok';
	if (status === 'failed') return 'chip-danger';
	if (status === 'queued') return 'chip-accent';
	return 'chip-dim';
}

async function load(): Promise<void> {
	try {
		const [inboundSettings, outbound] = await Promise.all([
			api.inboundWebhooks(),
			api.listWebhooks()
		]);
		inbound = inboundSettings.sources;
		defaultClientId = inboundSettings.defaultClientId;
		hooks = outbound;
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to load webhooks';
	}
}

onMount(async () => {
	await load();
});

// Keep the open delivery list fresh while it is expanded (house 30s poll).
function startDeliveryPoll(): void {
	if (pollTimer) clearInterval(pollTimer);
	if (!expandedId) return;
	pollTimer = setInterval(() => {
		api
			.listWebhookDeliveries({ webhookId: expandedId, limit: 25 })
			.then((rows) => (deliveries = rows))
			.catch(() => {});
	}, 30_000);
}

onDestroy(() => {
	if (pollTimer) clearInterval(pollTimer);
});

async function changeDefaultClient(clientId: string | null): Promise<void> {
	busy = true;
	error = null;
	notice = null;
	try {
		await api.setInboundDefaultClient(clientId);
		defaultClientId = clientId;
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to set the default client';
	} finally {
		busy = false;
	}
}

async function toggleInbound(source: string): Promise<void> {
	const row = inbound?.find((entry) => entry.source === source);
	busy = true;
	error = null;
	notice = null;
	try {
		await api.patchInboundSource(source, { enabled: !(row?.enabled ?? false) });
		await load();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to update the source';
	} finally {
		busy = false;
	}
}

async function rotateInbound(source: string): Promise<void> {
	if (
		!window.confirm('Rotate the secret? The current URL stops working immediately — update the vendor.')
	) {
		return;
	}
	busy = true;
	error = null;
	notice = null;
	try {
		await api.patchInboundSource(source, { rotate: true });
		await load();
		notice = `${SOURCE_LABELS[source] ?? source} secret rotated — the old URL no longer works`;
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to rotate the secret';
	} finally {
		busy = false;
	}
}

async function copyUrl(row: InboundSourceView): Promise<void> {
	if (!row.url) return;
	try {
		await navigator.clipboard.writeText(row.url);
		copied = row.source;
		setTimeout(() => (copied = null), 1500);
	} catch {
		// Clipboard unavailable (non-secure context) — the field selects on
		// focus, so a manual select+copy still works.
	}
}

function toggleNewEvent(event: string): void {
	newEvents = newEvents.includes(event)
		? newEvents.filter((entry) => entry !== event)
		: [...newEvents, event];
}

async function createOutbound(): Promise<void> {
	const url = newUrl.trim();
	if (!url) {
		error = 'enter the URL that will receive the pushes';
		return;
	}
	if (newEvents.length === 0) {
		error = 'pick at least one event';
		return;
	}
	busy = true;
	error = null;
	notice = null;
	try {
		await api.createWebhook({ url, events: newEvents });
		newUrl = '';
		newEvents = ['ticket.created'];
		await load();
		notice = 'hook added — deliveries start on the next subscribed ticket event';
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to add the hook';
	} finally {
		busy = false;
	}
}

async function toggleOutbound(hook: WebhookView): Promise<void> {
	busy = true;
	error = null;
	try {
		await api.patchWebhook(hook.id, { enabled: !hook.enabled });
		await load();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to update the hook';
	} finally {
		busy = false;
	}
}

async function removeHook(hook: WebhookView): Promise<void> {
	if (!window.confirm(`delete the hook for "${hook.url}"?`)) return;
	busy = true;
	error = null;
	try {
		await api.deleteWebhook(hook.id);
		if (expandedId === hook.id) {
			expandedId = null;
			deliveries = null;
		}
		await load();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to delete the hook';
	} finally {
		busy = false;
	}
}

async function ping(hook: WebhookView): Promise<void> {
	busy = true;
	error = null;
	notice = null;
	try {
		const res = await api.testWebhook(hook.id);
		notice = `test ping queued — watch the deliveries below (delivery ${res.id})`;
		expandedId = hook.id;
		deliveries = await api.listWebhookDeliveries({ webhookId: hook.id, limit: 25 });
		startDeliveryPoll();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to queue the test ping';
	} finally {
		busy = false;
	}
}

async function toggleExpanded(hookId: string): Promise<void> {
	if (expandedId === hookId) {
		expandedId = null;
		deliveries = null;
		startDeliveryPoll();
		return;
	}
	expandedId = hookId;
	try {
		deliveries = await api.listWebhookDeliveries({ webhookId: hookId, limit: 25 });
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to load deliveries';
	}
	startDeliveryPoll();
}

async function retryDelivery(id: string): Promise<void> {
	busy = true;
	error = null;
	try {
		await api.retryWebhookDelivery(id);
		if (expandedId) {
			deliveries = await api.listWebhookDeliveries({ webhookId: expandedId, limit: 25 });
		}
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to retry the delivery';
	} finally {
		busy = false;
	}
}

const loading = $derived(inbound === null && hooks === null);
</script>

<div
	class:mgmt={embedded}
	class:modal-scrim={!embedded}
	onmousedown={embedded ? undefined : onClose}
>
	<div
		class:mgmt-scroll={embedded}
		class:apikeys-modal={!embedded}
		onmousedown={embedded ? undefined : (event) => event.stopPropagation()}
	>
		<header class="mgmt-header">
			<div class="mgmt-head">webhooks</div>
			<button class="m-btn-dim" onclick={onClose}>close</button>
		</header>

		{#if error}
			<div class="mgmt-alert mgmt-alert-error">{error}</div>
		{/if}
		{#if notice && !error}
			<div class="mgmt-alert mgmt-alert-accent">{notice}</div>
		{/if}

		<div class="m-body-24">
			<section>
				<div class="m-eyebrow-lg">inbound — vendor alerts → tickets</div>
				<p class="mgmt-note m-mt1">
					Enable a source to generate its URL, then hand that URL to the monitoring tool.
					An alert creates a ticket on the default client; a repeat of an open alert
					updates that ticket, and a recovery closes it.
				</p>
				<div class="m-row m-mt3">
					<span class="m-field-label-w32">default client</span>
					<select
						value={defaultClientId ?? ''}
						disabled={busy}
						class="m-input fw"
						onchange={(event) =>
							void changeDefaultClient(
								(event.currentTarget as HTMLSelectElement).value === ''
									? null
									: (event.currentTarget as HTMLSelectElement).value
							)}
					>
						<option value="">none — inbound alerts are rejected (409)</option>
						{#each clients as client (client.id)}
							<option value={client.id}>{client.name}</option>
						{/each}
					</select>
				</div>
				<div class="m-mt3 m-stack-8">
					{#if loading}
						<div class="mgmt-note">loading…</div>
					{/if}
					{#each inbound ?? [] as row (row.source)}
						<div class="wb-row">
							<div class="m-row-wrap">
								<span class="m-src-label">
									{SOURCE_LABELS[row.source] ?? row.source}
								</span>
								<button
									class={row.enabled ? 'm-toggle-ok' : 'm-btn-dim'}
									disabled={busy}
									onclick={() => void toggleInbound(row.source)}
								>
									{row.enabled ? 'enabled' : 'disabled'}
								</button>
								{#if row.url}
									<input
										readonly
										value={row.url}
										class="m-input m-src-url"
										onfocus={(event) =>
											(event.currentTarget as HTMLInputElement).select()}
									/>
									<button class="m-btn-dim" onclick={() => void copyUrl(row)}>
										{copied === row.source ? 'copied' : 'copy'}
									</button>
									<button
										class="m-btn-dim"
										disabled={busy}
										onclick={() => void rotateInbound(row.source)}
									>
										rotate secret
									</button>
								{:else}
									<span class="m-hint">enable to generate the URL</span>
								{/if}
							</div>
						</div>
					{/each}
				</div>
				<p class="m-hint m-mt2">
					The secret rides the URL path, so it can appear in vendor or proxy access logs
					— rotation is the remedy (the old URL stops working immediately). Per-vendor
					recipes in docs/DEPLOYMENT.md.
				</p>
			</section>

			<section>
				<div class="m-eyebrow-lg">outbound — ticket events → your URLs</div>
				<p class="mgmt-note m-mt1">
					Each hook gets a runtime-generated secret; every delivery is a signed JSON push
					(x-kipple-signature) with retry + backoff. Nothing is sent until you add a hook.
				</p>
				<div class="m-box-2 m-mt3">
					<div class="m-row-wrap">
						<input
							bind:value={newUrl}
							placeholder="https://your-endpoint.example/hook"
							class="m-input fw"
						/>
						<button
							class="m-btn"
							disabled={busy}
							onclick={() => void createOutbound()}
						>
							add hook
						</button>
					</div>
					<div class="wb-checks">
						{#each RULE_EVENTS as event (event)}
							<label class="wb-check">
								<input
									type="checkbox"
									checked={newEvents.includes(event)}
									onchange={() => toggleNewEvent(event)}
								/>
								{event}
							</label>
						{/each}
					</div>
				</div>
				<div class="m-mt2 m-stack-8">
					{#if loading}
						<div class="mgmt-note">loading…</div>
					{/if}
					{#each hooks ?? [] as hook (hook.id)}
						<div class="wb-row">
							<div class="m-row-wrap">
								<span class="wb-url" title={hook.url}>{hook.url}</span>
								<button
									class={hook.enabled ? 'm-toggle-ok' : 'm-btn-dim'}
									disabled={busy}
									onclick={() => void toggleOutbound(hook)}
								>
									{hook.enabled ? 'enabled' : 'disabled'}
								</button>
								<span class="m-chip {statusChipClass(hook.lastStatus)}">
									{hook.lastStatus ?? 'never'}
								</span>
								<button
									class="m-btn-dim"
									disabled={busy}
									onclick={() => void ping(hook)}
								>
									test ping
								</button>
								<button
									class="m-btn-dim"
									onclick={() => void toggleExpanded(hook.id)}
								>
									deliveries
								</button>
								<button
									class="m-btn-dim"
									disabled={busy}
									onclick={() => void removeHook(hook)}
								>
									delete
								</button>
							</div>
							{#if hook.lastError}
								<div class="wb-error">last error: {hook.lastError}</div>
							{/if}
							{#if hook.lastDeliveredAt}
								<div class="wb-delivered">
									last delivery {new Date(hook.lastDeliveredAt).toLocaleString()}
								</div>
							{/if}
							{#if expandedId === hook.id}
								<div class="wb-deliveries">
									{#each deliveries ?? [] as row (row.id)}
										<div class="wb-delivery">
											<span class="m-chip m-chip-xs {statusChipClass(row.status)}">
												{row.status}
											</span>
											<span class="wb-delivery-text">{row.event}</span>
											<span class="wb-delivery-text">attempt {row.attempts}</span>
											{#if row.sentAt}
												<span class="wb-delivery-text">
													sent {new Date(row.sentAt).toLocaleString()}
												</span>
											{/if}
											{#if row.error}
												<span
													class="wb-delivery-error"
													title={row.error}
												>
													{row.error}
												</span>
											{/if}
											{#if row.status === 'queued'}
												<span
													class="wb-delivery-error"
													title={row.payloadPreview}
													style="color: var(--color-dim);"
												>
													{row.payloadPreview}
												</span>
											{/if}
											{#if row.status === 'queued' || row.status === 'failed'}
												<button
													class="m-btn-dim"
													onclick={() => void retryDelivery(row.id)}
												>
													retry
												</button>
											{/if}
										</div>
									{/each}
									{#if deliveries !== null && deliveries.length === 0}
										<div class="wb-delivery-text" style="padding: 4px 0;">
											no deliveries yet
										</div>
									{/if}
								</div>
							{/if}
						</div>
					{/each}
				</div>
			</section>
		</div>
	</div>
</div>
