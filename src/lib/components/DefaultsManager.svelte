<script lang="ts">
// Instance-wide defaults (legacy DefaultsManager). Precedence (per
// surface): the viewer's own theme choice ("your theme") > the instance
// default > the built-in (console for agents, slate for the portal); on
// the portal a client's branding theme (set on the Clients page) sits
// between the two. The panel surfaces every factor, because a saved
// default that a per-user row shadows looks like a dead save button.
import { onDestroy, onMount } from 'svelte';

import { api } from '#lib/api-client';
import { agentThemes, portalThemes } from '#lib/shared/themes';
import { applyTheme } from '#lib/theme';

let {
	onClose,
	embedded = false
}: {
	onClose: () => void;
	embedded?: boolean;
} = $props();

let agentTheme = $state('');
let portalTheme = $state('');
let personalTheme = $state('');
let maxMb = $state('');
let allowedMimes = $state('');
let busy = $state(false);
let error = $state<string | null>(null);
let notice = $state<string | null>(null);
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

onMount(() => {
	Promise.all([api.instanceDefaults(), api.uploadSettings(), api.me()])
		.then(([defaults, uploads, me]) => {
			agentTheme = defaults.agentTheme ?? '';
			portalTheme = defaults.portalTheme ?? '';
			personalTheme = me?.preferences.theme ?? '';
			maxMb = String(uploads.maxMb);
			allowedMimes = uploads.allowedMimes.join('\n');
		})
		.catch((err: unknown) => {
			error = err instanceof Error ? err.message : 'failed to load instance defaults';
		});
});

onDestroy(() => {
	if (noticeTimer) clearTimeout(noticeTimer);
});

// Apply the resolved agent-side theme (the port of the legacy
// resolveThemeChoice for staff: personal > agent default > built-in).
function applyResolved(me: {
	preferences: { theme: string | null; colorMode: string };
	agentDefaultTheme: string;
} | null): void {
	if (!me) return;
	applyTheme({
		theme: me.preferences.theme ?? me.agentDefaultTheme,
		colorMode: me.preferences.colorMode as 'light' | 'dark' | 'system'
	});
}

// The viewer's own choice: applies immediately (the same house pattern as
// the topbar picker), and is what shadows the defaults when set.
async function changePersonal(value: string): Promise<void> {
	const previous = personalTheme;
	personalTheme = value;
	notice = null;
	try {
		await api.savePreferences({ theme: value || null });
		applyResolved(await api.me());
	} catch (err) {
		personalTheme = previous;
		error = err instanceof Error ? err.message : 'failed to save your theme';
	}
}

async function save(): Promise<void> {
	busy = true;
	error = null;
	notice = null;
	try {
		await api.patchInstanceDefaults({
			agentTheme: agentTheme || null,
			portalTheme: portalTheme || null
		});
		const mb = Number.parseInt(maxMb, 10);
		const mimes = allowedMimes
			.split('\n')
			.map((line) => line.trim())
			.filter(Boolean);
		if (Number.isFinite(mb) && mb >= 1) {
			await api.patchUploadSettings({ maxMb: mb, allowedMimes: mimes });
		}
		// Apply the new defaults to the open app so the save is visible
		// without a reload, and re-read the viewer's own row for the notice.
		const me = await api.me();
		applyResolved(me);
		personalTheme = me?.preferences.theme ?? '';
		notice = me?.preferences.theme
			? 'saved — your personal theme still applies to you (see "your theme" above)'
			: 'saved';
		noticeTimer = setTimeout(() => (notice = null), 3000);
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to save instance defaults';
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
			<div class="mgmt-head">instance defaults</div>
			<button class="m-btn-dim" onclick={onClose}>close</button>
		</header>

		{#if error}
			<div class="mgmt-alert mgmt-alert-error">{error}</div>
		{/if}
		{#if notice}
			<div class="mgmt-alert mgmt-alert-ok">{notice}</div>
		{/if}

		<div class="mgmt-body">
			<p class="mgmt-note">
				What users see without their own theme choice: agents get the agent default, the
				client portal gets the portal default (client branding still wins over it).
				“default” = the built-in (console for agents, slate for the portal). A personal
				choice below overrides these defaults for that user.
			</p>
			<div class="m-row">
				<span class="m-field-label">your theme</span>
				<select bind:value={personalTheme} class="m-input" onchange={() => void changePersonal(personalTheme)}>
					<option value="">default (follows the agent default)</option>
					{#each agentThemes() as meta (meta.id)}
						<option value={meta.id}>{meta.label}</option>
					{/each}
				</select>
			</div>
			<div class="m-row">
				<span class="m-field-label">agent default</span>
				<select bind:value={agentTheme} class="m-input">
					<option value="">default</option>
					{#each agentThemes() as meta (meta.id)}
						<option value={meta.id}>{meta.label}</option>
					{/each}
				</select>
			</div>
			<div class="m-row">
				<span class="m-field-label">portal default</span>
				<select bind:value={portalTheme} class="m-input">
					<option value="">default</option>
					{#each portalThemes() as meta (meta.id)}
						<option value={meta.id}>{meta.label}</option>
					{/each}
				</select>
			</div>
			<p class="m-fine">
				A client’s branding theme (set on the Clients page) wins over the portal default for
				that client.
			</p>
			<div class="m-divider">
				<p class="mgmt-note">
					Upload limits: max file size in MB (1–4096) and the allowed MIME types — one
					per line, e.g. <span class="m-mono-s">image/*</span> or{' '}
					<span class="m-mono-s">application/pdf</span>. An empty list allows
					everything.
				</p>
				<div class="m-row">
					<span class="m-field-label">max size</span>
					<input bind:value={maxMb} inputmode="numeric" class="m-input" />
					<span class="mgmt-note">MB</span>
				</div>
				<div class="m-row-start m-mt2">
					<span class="m-field-label m-pt1">allowed types</span>
					<textarea
						bind:value={allowedMimes}
						rows={4}
						class="m-input fw m-mono-s"
						placeholder="image/*&#10;application/pdf"
					></textarea>
				</div>
			</div>
			<div class="m-row-end">
				<button class="m-btn" disabled={busy} onclick={() => void save()}>save</button>
			</div>
		</div>
	</div>
</div>
