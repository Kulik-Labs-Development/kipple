<script lang="ts">
// API & MCP superuser panel (Phase 2 row 1, legacy ApiKeysManager). Key
// list + create (the full key is shown exactly once, with copy + a
// one-time warning) + revoke with confirm. The list rows show metadata
// only — the API never returns key material after creation.
import { onMount } from 'svelte';
import {
	api,
	API_KEY_SCOPES,
	type ApiKeyRow,
	type ApiKeyScope
} from '#lib/api-client';

let {
	onClose,
	embedded = false
}: {
	onClose: () => void;
	embedded?: boolean;
} = $props();

let keys = $state<ApiKeyRow[]>([]);
let loaded = $state(false);
let error = $state<string | null>(null);
let showCreate = $state(false);
let name = $state('');
let scopes = $state<ApiKeyScope[]>([]);
let expires = $state('');
let busy = $state(false);
let created = $state<string | null>(null);
let copied = $state(false);

function refresh(): void {
	api
		.listApiKeys()
		.then((rows) => {
			keys = rows;
			loaded = true;
		})
		.catch((err: unknown) => {
			error = err instanceof Error ? err.message : 'failed to load api keys';
		});
}

onMount(() => {
	refresh();
});

function toggleScope(scope: ApiKeyScope): void {
	scopes = scopes.includes(scope) ? scopes.filter((s) => s !== scope) : [...scopes, scope];
}

async function create(): Promise<void> {
	if (!name.trim() || scopes.length === 0) return;
	busy = true;
	error = null;
	try {
		const row = await api.createApiKey({
			name: name.trim(),
			scopes,
			expiresAt: expires ? new Date(expires).toISOString() : null
		});
		created = row.key;
		copied = false;
		showCreate = false;
		name = '';
		scopes = [];
		expires = '';
		refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to create key';
	} finally {
		busy = false;
	}
}

async function copy(): Promise<void> {
	if (!created) return;
	try {
		await copyToClipboard(created);
		copied = true;
	} catch {
		/* the value stays visible — the user can select it manually */
	}
}

async function revoke(row: ApiKeyRow): Promise<void> {
	if (!window.confirm(`Revoke “${row.name}”? Anything using this key stops working immediately.`))
		return;
	error = null;
	try {
		await api.revokeApiKey(row.id);
		refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to revoke key';
	}
}

function stamp(value: string | null, neverLabel: string): string {
	if (!value) return neverLabel;
	return new Date(value).toISOString().slice(0, 10);
}

function keyStatus(row: ApiKeyRow): 'active' | 'revoked' | 'expired' {
	if (row.revokedAt) return 'revoked';
	if (row.expiresAt && new Date(row.expiresAt).getTime() < Date.now()) return 'expired';
	return 'active';
}

function copyToClipboard(text: string): Promise<void> {
	if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
	// fallback for non-secure contexts (local http deploys)
	const area = document.createElement('textarea');
	area.value = text;
	document.body.append(area);
	area.select();
	document.execCommand('copy');
	area.remove();
	return Promise.resolve();
}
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
			<div class="mgmt-head">
				<span>API & MCP (superuser)</span>
				<a
					href="/v1/openapi.json"
					target="_blank"
					rel="noopener noreferrer"
					class="m-spec-link"
				>
					openapi spec
				</a>
			</div>
			<button class="m-btn-dim" onclick={onClose}>close</button>
		</header>

		<div class="mgmt-body">
			<p class="mgmt-note">
				Scoped API keys for the public REST API and the MCP server. A key acts as you and
				is limited to the scopes you check — the OpenAPI spec documents the routes and
				shapes.
			</p>

			{#if error}
				<div class="mgmt-error">{error}</div>
			{/if}

			{#if created}
				<div class="key-banner">
					<div class="key-banner-title">your new key</div>
					<div class="m-row m-mt15">
						<code class="key-banner-code">{created}</code>
						<button class="m-btn" onclick={() => void copy()}>
							{copied ? 'copied' : 'copy'}
						</button>
						<button class="key-done" onclick={() => (created = null)}>done</button>
					</div>
					<div class="key-banner-note">
						Copy it now — it is shown exactly once and can never be retrieved again.
					</div>
				</div>
			{/if}

			<div class="m-row-between">
				<span class="m-eyebrow">api keys</span>
				<button class="m-btn" onclick={() => (showCreate = !showCreate)}>+ new key</button>
			</div>

			{#if showCreate}
				<div class="m-create">
					<div class="m-row">
						<span class="m-field-label">name</span>
						<input
							bind:value={name}
							placeholder="e.g. ci-runner"
							class="m-input fw"
						/>
					</div>
					<div>
						<div class="mgmt-note m-mb6">scopes</div>
						<div class="m-grid2-4">
							{#each API_KEY_SCOPES as scope (scope)}
								<label class="m-check2">
									<input
										type="checkbox"
										checked={scopes.includes(scope)}
										onchange={() => toggleScope(scope)}
									/>
									{scope}
								</label>
							{/each}
						</div>
						<div class="m-hint m-mt4">
							a key acts as you (superuser) within the checked scopes
						</div>
					</div>
					<div class="m-row">
						<span class="m-field-label">expires (optional)</span>
						<input
							type="datetime-local"
							bind:value={expires}
							class="m-input w56"
						/>
					</div>
					<div class="m-row-end">
						<button
							class="m-btn"
							disabled={busy || !name.trim() || scopes.length === 0}
							onclick={() => void create()}
						>
							{busy ? 'CREATING…' : 'create key'}
						</button>
					</div>
				</div>
			{/if}

			{#if loaded && keys.length === 0}
				<div class="m-empty">
					No API keys yet. Create one to hand to the MCP server or external tooling.
				</div>
			{/if}

			{#if keys.length > 0}
				<table class="m-table">
					<thead>
						<tr>
							<th>name</th>
							<th>prefix</th>
							<th>scopes</th>
							<th>created</th>
							<th>last used</th>
							<th>expires</th>
							<th>status</th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{#each keys as row (row.id)}
							{@const status = keyStatus(row)}
							<tr>
								<td class="bold">{row.name}</td>
								<td class="mono">kip_{row.prefix}…</td>
								<td class="dim">{row.scopes.join(' ')}</td>
								<td>{stamp(row.createdAt, '—')}</td>
								<td>{stamp(row.lastUsedAt, '—')}</td>
								<td>{stamp(row.expiresAt, 'never')}</td>
								<td
									class="m-status uppercase"
									style={
										status === 'active'
											? 'color: var(--color-ok);'
											: status === 'expired'
												? 'color: var(--color-warn);'
												: 'color: var(--color-danger);'
									}
								>
									{status === 'active' ? 'active' : status === 'expired' ? 'expired' : 'revoked'}
								</td>
								<td class="right">
									{#if status === 'active'}
										<button
											class="m-btn-revoke"
											onclick={() => void revoke(row)}
										>
											revoke
										</button>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
	</div>
</div>
