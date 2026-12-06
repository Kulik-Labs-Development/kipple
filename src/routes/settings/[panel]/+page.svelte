<script lang="ts">
// System settings page (legacy view === 'system' + systemSection). The
// drawer's highlighted row IS the URL (/settings/<panel>); every manager
// self-loads its data (legacy useEffect parity). closeSystem = back to the open ticket (or /).
import { goto, invalidateAll } from '$app/navigation';
import { page } from '$app/state';
import type { PageData } from '../$types';

import { onMount } from 'svelte';
import { get } from 'svelte/store';

import { api, type ClientRow, type StaffRow } from '#lib/api-client';
import AutomationManager from '#lib/components/AutomationManager.svelte';
import ApiKeysManager from '#lib/components/ApiKeysManager.svelte';
import DefaultsManager from '#lib/components/DefaultsManager.svelte';
import HoldsManager from '#lib/components/HoldsManager.svelte';
import MailManager from '#lib/components/MailManager.svelte';
import SettingsPanel from '#lib/components/SettingsPanel.svelte';
import SlaManager from '#lib/components/SlaManager.svelte';
import UsersManager from '#lib/components/UsersManager.svelte';
import WebhooksManager from '#lib/components/WebhooksManager.svelte';
import { selectedTicket } from '#lib/queue';
import type { SlaConfig } from '#lib/api-client';

let { data }: { data: PageData } = $props();
const me = $derived(data.me);
const panel = $derived(page.url.pathname.replace(/^\/settings\/?/, '') || 'general');

let clients = $state<ClientRow[]>([]);
let staff = $state<StaffRow[]>([]);
let slaConfig = $state<SlaConfig | null>(null);

onMount(async () => {
	try {
		[clients, staff] = await Promise.all([api.clients(), api.staff()]);
	} catch {
		/* the managers surface their own load errors */
	}
	if (panel === 'sla') {
		try {
			slaConfig = await api.slaConfig();
		} catch {
			slaConfig = null;
		}
	}
});

function closeSystem(): void {
	// Back out of a system settings page: the section unmounts, the queue
	// returns, and the drawer collapses (the expander rail stays). The
	// open ticket survives (legacy closeSystem keeps selectedId, so the
	// slide-over reopens over the queue).
	const id = get(selectedTicket);
	void goto(id ? `/tickets/${id}` : '/');
}

function onChanged(): void {
	// Legacy: refresh the queue list (+ detail + slaConfig) after a
	// settings mutation so chips/badges stay honest.
	void invalidateAll();
}
</script>

{#if panel === 'general' && me}
	<SettingsPanel
		user={me.user}
		ssoEnabled={me.ssoEnabled}
		onProfileSaved={() => {
			// name/email ride /v1/me — re-read on the next navigation
		}}
		onClose={closeSystem}
		embedded
	/>
{:else if panel === 'appearance' || panel === 'uploads'}
	<DefaultsManager onClose={closeSystem} embedded />
{:else if panel === 'users' || panel === 'invites'}
	<UsersManager onClose={closeSystem} embedded />
{:else if panel === 'sla'}
	{#if slaConfig}
		<SlaManager
			config={slaConfig}
			onChanged={onChanged}
			onClose={closeSystem}
			embedded
		/>
	{/if}
{:else if panel === 'automation'}
	<AutomationManager
		clients={clients}
		staff={staff}
		onClose={closeSystem}
		onChanged={onChanged}
	/>
{:else if panel === 'holds'}
	<HoldsManager onClose={closeSystem} embedded />
{:else if panel === 'api'}
	<ApiKeysManager onClose={closeSystem} embedded />
{:else if panel === 'mail'}
	<MailManager onClose={closeSystem} embedded />
{:else if panel === 'webhooks'}
	<WebhooksManager clients={clients} onClose={closeSystem} embedded />
{/if}
