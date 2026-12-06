<script lang="ts">
// Clients & portal branding (legacy ClientManager): the client list,
// per-client portal branding (theme / accent / logo — URL or uploaded),
// and the self-registration domain list. The full page behind the
// drawer's clients + self-registration items.
import { onMount } from 'svelte';
import { api, type ClientRow, type ClientBranding } from '#lib/api-client';
import { portalThemes } from '#lib/shared/themes';

let {
	onSaved,
	onClose
}: {
	onSaved: () => void;
	onClose: () => void;
} = $props();

let clients = $state<ClientRow[]>([]);
let selectedId = $state<string | null>(null);
let theme = $state('default');
let accent = $state('');
let logoUrl = $state('');
let logoBroken = $state(false);
let logoKey = $state<string | null>(null);
let logoUploadBusy = $state(false);
let logoFileEl: HTMLInputElement | undefined = $state();
let selfRegDomains = $state('');
let newName = $state('');
let newDomain = $state('');
let error = $state<string | null>(null);
let saving = $state(false);

const HEX6 = /^#[0-9a-fA-F]{6}$/;

const selected = $derived(clients.find((client) => client.id === selectedId) ?? null);
const previewLogo = $derived.by(() =>
	logoUrl.trim()
		? logoUrl.trim()
		: selectedId && logoKey
			? `/v1/clients/${selectedId}/logo`
			: null
);

function brandingSummary(client: ClientRow): string {
	const parts: string[] = [];
	if (client.branding?.themeId) parts.push(`theme:${client.branding.themeId}`);
	if (client.branding?.accent) parts.push(`accent:${client.branding.accent}`);
	if (client.branding?.logoUrl) parts.push('logo');
	if (client.selfRegDomains?.length) parts.push(`selfreg:${client.selfRegDomains.length}`);
	return parts.join(' · ');
}

async function refresh(): Promise<void> {
	clients = await api.clients();
}

// load the selected client's branding into the form when the selection
// changes (not on every refetch, so typing never clobbers the draft)
function loadSelection(): void {
	const client = clients.find((row) => row.id === selectedId);
	theme = client?.branding?.themeId ?? 'default';
	accent = client?.branding?.accent ?? '';
	const savedLogo = client?.branding?.logoUrl ?? '';
	logoUrl = /^https?:\/\//i.test(savedLogo) ? savedLogo : '';
	logoKey = savedLogo && !/^https?:\/\//i.test(savedLogo) ? savedLogo : null;
	logoBroken = false;
	selfRegDomains = (client?.selfRegDomains ?? []).join(', ');
}

onMount(async () => {
	await refresh().catch((err: unknown) => {
		error = err instanceof Error ? err.message : 'failed to load clients';
	});
	loadSelection();
});

function buildBranding(): ClientBranding | null {
	const out: ClientBranding = {};
	if (theme !== 'default') out.themeId = theme;
	if (accent.trim()) out.accent = accent.trim();
	if (logoUrl.trim()) out.logoUrl = logoUrl.trim();
	else if (logoKey) out.logoUrl = logoKey;
	return Object.keys(out).length > 0 ? out : null;
}

async function run(action: () => Promise<unknown>, fallback: string): Promise<void> {
	error = null;
	saving = true;
	try {
		await action();
		onSaved();
	} catch (err) {
		error = err instanceof Error ? err.message : fallback;
	} finally {
		saving = false;
	}
}

function saveBranding(): void {
	if (!selectedId) return;
	void run(() => api.updateClient(selectedId, { branding: buildBranding() }), 'branding save failed');
}

function clearBranding(): void {
	if (!selectedId) return;
	void run(() => api.updateClient(selectedId, { branding: null }), 'clearing branding failed');
}

function saveSelfReg(): void {
	if (!selectedId) return;
	const domains = selfRegDomains
		.split(',')
		.map((domain) => domain.trim())
		.filter(Boolean);
	void run(
		() =>
			api.updateClient(selectedId, {
				selfRegDomains: domains.length > 0 ? domains : null
			}),
		'saving self-registration domains failed'
	);
}

async function uploadLogo(): Promise<void> {
	if (!selectedId || !logoFileEl?.files?.[0]) return;
	const file = logoFileEl.files[0];
	if (logoFileEl) logoFileEl.value = '';
	error = null;
	logoUploadBusy = true;
	try {
		const res = await api.uploadClientLogo(selectedId, file);
		logoKey = res.logoUrl;
		logoUrl = '';
		logoBroken = false;
		onSaved();
		void refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'logo upload failed';
	} finally {
		logoUploadBusy = false;
	}
}

async function deleteLogo(): Promise<void> {
	if (!selectedId || !logoKey) return;
	error = null;
	logoUploadBusy = true;
	try {
		await api.deleteClientLogo(selectedId);
		logoKey = null;
		logoBroken = false;
		onSaved();
		void refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'logo removal failed';
	} finally {
		logoUploadBusy = false;
	}
}

function createClient(): void {
	const name = newName.trim();
	if (!name) {
		error = 'client name is required';
		return;
	}
	void run(
		async () => {
			await api.createClient({ name, domain: newDomain.trim() || undefined });
			newName = '';
			newDomain = '';
		},
		'creating the client failed'
	);
}
</script>

<div class="clients-page">
	<header class="mgmt-header">
		<div class="mgmt-head">clients &amp; portal branding</div>
		<button class="m-btn-dim" onclick={onClose}>close</button>
	</header>

	{#if error}
		<div class="mgmt-alert mgmt-alert-error">{error}</div>
	{/if}

	<div class="clients-scroll">
		<section class="m-stack-8">
			<h2 class="settings-h2">new client</h2>
			<div class="m-row">
				<input
					bind:value={newName}
					placeholder="company name"
					class="m-input w56"
				/>
				<input
					bind:value={newDomain}
					placeholder="email domain (optional)"
					class="m-input w52"
				/>
				<button class="m-btn" disabled={saving} onclick={createClient}>
					add client
				</button>
			</div>
		</section>

		<section class="m-stack-8">
			<h2 class="settings-h2">clients ({clients.length})</h2>
			{#if clients.length === 0}
				<p class="mgmt-note">No clients yet.</p>
			{:else}
				<ul class="m-stack-1">
					{#each clients as client (client.id)}
						<li>
							<button
								class="client-row"
								class:active={selectedId === client.id}
								onclick={() => {
									selectedId = client.id;
									loadSelection();
								}}
							>
								<span class="client-row-name">
									{client.name}
									{#if client.domain}
										<span class="client-row-domain">{client.domain}</span>
									{/if}
								</span>
								<span class="client-row-summary">
									{brandingSummary(client)}
								</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		{#if selected}
			<section class="settings-section divider">
				<h2 class="settings-h2">portal branding — {selected.name}</h2>
				<p class="mgmt-note">
					Applies to this client's portal only: theme, accent color, and logo. The
					agent workspace is never affected.
				</p>
				<div class="m-row">
					<span class="m-field-label">theme</span>
					<select bind:value={theme} class="m-input">
						<option value="default">instance default</option>
						{#each portalThemes() as meta (meta.id)}
							<option value={meta.id}>{meta.label}</option>
						{/each}
					</select>
				</div>
				<div class="m-row">
					<span class="m-field-label">accent</span>
					<input
						type="color"
						value={HEX6.test(accent) ? accent : '#0b5fff'}
						aria-label="accent color picker"
						class="client-color"
						onchange={(event) =>
							(accent = (event.currentTarget as HTMLInputElement).value)}
					/>
					<input
						bind:value={accent}
						placeholder="#hex (empty = theme accent)"
						class="m-input w40"
					/>
					{#if accent}
						<button class="m-btn-dim" onclick={() => (accent = '')}>reset</button>
					{/if}
				</div>
				<div class="m-row">
					<span class="m-field-label">logo url</span>
					<input
						bind:value={logoUrl}
						placeholder="https://…/logo.png (external URL, optional)"
						class="m-input w72"
						oninput={() => (logoBroken = false)}
					/>
					{#if previewLogo}
						{#if logoBroken}
							<span class="mgmt-note text-danger">image failed to load</span>
						{:else}
							<img
								src={previewLogo}
								alt="logo preview"
								class="client-logo-preview"
								onerror={() => (logoBroken = true)}
							/>
						{/if}
					{/if}
				</div>
				<div class="m-row">
					<span class="m-field-label">logo file</span>
					<input
						bind:this={logoFileEl}
						type="file"
						accept="image/png,image/jpeg,image/webp,image/gif"
						class="hidden"
					/>
					<button
						class="m-btn"
						disabled={logoUploadBusy || saving}
						onclick={() => void uploadLogo()}
					>
						upload logo
					</button>
					{#if logoKey}
						<button
							class="m-btn-dim"
							disabled={logoUploadBusy || saving}
							onclick={() => void deleteLogo()}
						>
							remove logo
						</button>
					{/if}
				</div>
				<div class="m-row m-pt1b">
					<button class="m-btn" disabled={saving} onclick={saveBranding}>
						save branding
					</button>
					<button class="m-btn-dim" disabled={saving} onclick={clearBranding}>
						clear branding
					</button>
				</div>
			</section>
		{/if}

		{#if selected}
			<section class="settings-section divider">
				<h2 class="settings-h2">client self-registration — {selected.name}</h2>
				<p class="mgmt-note">
					Off by default: only people whose email ends with one of these domains can
					create a portal account from the login screen. Magic link stays the only
					sign-in method.
				</p>
				<div class="m-row">
					<span class="m-field-label">domains</span>
					<input
						bind:value={selfRegDomains}
						placeholder="clientcorp.com, clientcorp.org (empty = off)"
						class="m-input w80"
					/>
				</div>
				<div class="m-row m-pt1b">
					<button class="m-btn" disabled={saving} onclick={saveSelfReg}>
						save self-registration
					</button>
				</div>
			</section>
		{/if}
	</div>
</div>
