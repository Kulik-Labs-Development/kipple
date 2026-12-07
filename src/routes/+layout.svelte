<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
import { page } from '$app/state';
	import '../app.css';
	import type { PageData } from './$types';

	import { type Snippet, onMount } from 'svelte';

	import LoginView from '#lib/components/LoginView.svelte';
	import MfaSetupView from '#lib/components/MfaSetupView.svelte';
	import NewTicket from '#lib/components/NewTicket.svelte';
	import NotificationBell from '#lib/components/NotificationBell.svelte';
	import PortalView from '#lib/components/PortalView.svelte';
	import QueueRail from '#lib/components/QueueRail.svelte';
	import SettingsDrawer from '#lib/components/SettingsDrawer.svelte';
	import type { DrawerPanel } from '#lib/components/SettingsDrawer.svelte';
	import SettingsPanel from '#lib/components/SettingsPanel.svelte';
	import SetupForm from '#lib/components/SetupForm.svelte';
	import Statusbar from '#lib/components/Statusbar.svelte';
	import TimeSection from '#lib/components/TimeSection.svelte';
	import { api, type ClientRow } from '#lib/api-client';
	import { formatClock } from '#lib/format';
	import {
		initialsOf,
		parseRail,
		PRESENCE_VALUES,
		queueCounts,
		search as searchStore,
		selectedTicket,
		type Presence,
		type RailSel,
	} from '#lib/queue';
	import { activeTimer, POLL_MS, startTimerPolling, toggleTimer } from '#lib/timer';
	import type { ColorMode, ThemeId } from '#lib/shared';
	// the themes subpath, NOT the #lib/shared barrel: the barrel re-exports the
// node:crypto modules (apiKeys, crypto), which the browser build rejects
// (the legacy @kipple/shared/themes subpath rule, kept across the fold-in)
import { agentThemes } from '#lib/shared/themes';
	import { applyTheme, readStoredTheme, watchSystemScheme } from '#lib/theme';

	let { data, children }: { data: PageData; children: Snippet } = $props();
	const me = $derived(data.me);
	const isStaff = $derived(me ? me.user.role !== 'contact' : false);
	const isSuperuser = $derived(me ? me.user.role === 'superuser' : false);

	// Color mode (light-mode queue beat): the toggle applies immediately
	// (device storage) and PATCHes the preference best-effort. 'system'
	// tracks the OS scheme live (old-web parity: watchSystemScheme).
	// svelte-ignore state_referenced_locally — seeded once from the session prop (legacy useState shape); the toggle owns the flip after that
let mode = $state<ColorMode>(me?.preferences.colorMode ?? 'system');
	let stopSchemeWatch: (() => void) | undefined;

	const currentTheme = $derived(me ? (me.preferences.theme ?? me.agentDefaultTheme) : 'console');

	// Self-service presence (legacy profile menu): the value is the
	// server row (PATCH /v1/me/presence); menu select + /me load only.
	// svelte-ignore state_referenced_locally — seeded once; the menu select owns the flip
let presence = $state<Presence>((me?.user.presence as Presence) ?? 'online');

	// Theme preference (legacy profile menu): 'default' = the company
	// setting (agentDefaultTheme), a concrete id = the personal row.
// svelte-ignore state_referenced_locally — seeded once from the session prop; the profile menu owns the flip after that
	let theme = $state<string>(me?.preferences.theme ?? 'default');
	const themeOptions = $derived([{ id: 'default', label: 'default' }, ...agentThemes()]);

	// User chip: the uploaded avatar (served by /v1/me/avatar) degrades
	// to an initials chip (legacy Avatar behavior).
// svelte-ignore state_referenced_locally — seeded once from the session prop (legacy useState shape)
	let avatarOk = $state(Boolean(me?.user.image));

	function applyChoice(colorMode: ColorMode) {
		applyTheme({ theme: currentTheme, colorMode });
	}

	function startSchemeWatch() {
		stopSchemeWatch?.();
		if (mode === 'system') {
			stopSchemeWatch = watchSystemScheme(() => applyChoice('system'));
		}
	}

	function changeTheme(value: string) {
		theme = value;
		const nextTheme = value === 'default' ? currentTheme : value;
		applyTheme({ theme: nextTheme, colorMode: mode });
		api.savePreferences({ theme: value === 'default' ? null : (value as ThemeId) }).catch(() => {
			/* best effort - the device choice is already applied */
			});
	}

	function changePresence(next: Presence) {
		presence = next;
		api.setPresence(next).catch(() => {
			/* best effort - the dot already moved */
		});
	}

	// The topbar search (legacy topbar chrome): the input lives here, the
	// filter runs in the queue view (they share the search store).
	let searchEl: HTMLInputElement | undefined = $state();

	// The active-timer chip (legacy WorkspaceView): the 30s poll lives in
	// lib/timer, the 1s clock tick runs only while a timer is running.
	let now = $state(Date.now());
	let ticker: ReturnType<typeof setInterval> | undefined;

	function syncTicker(hasEntry: boolean) {
		if (hasEntry && !ticker) ticker = setInterval(() => (now = Date.now()), 1000);
		if (!hasEntry && ticker) {
			clearInterval(ticker);
			ticker = undefined;
		}
	}

	// The open ticket from the URL (the slide-over page is /tickets/:id).
	function selectedTicketId(): string | null {
		const match = page.url.pathname.match(/^\/tickets\/([^/]+)$/);
		return match ? decodeURIComponent(match[1]) : null;
	}

	onMount(() => {
		if (me) {
			applyChoice(me.preferences.colorMode);
			startSchemeWatch();
		} else {
			const stored = readStoredTheme();
			if (stored) applyTheme(stored);
		}
		if (!isStaff) return;
		const stopPolling = startTimerPolling();
// 30s poll (legacy WorkspaceView effect): the queue list, the open
// detail and the sla config re-load via invalidate (the timer and the
// bell run their own 30s cycles).
const stopDataPolling = setInterval(() => void invalidateAll(), POLL_MS);

// realtime ticket frames: any thread-affecting write (inbound email,
// an agent's update or a patch) fans out a 'ticket' frame; the open
// view + queue re-load via the same invalidate the 30s poll uses.
const ticketStream = new EventSource('/v1/events');
ticketStream.addEventListener('ticket', () => void invalidateAll());
		const timerSub = activeTimer.subscribe((value) => syncTicker(Boolean(value.entry)));
		// The `T` shortcut toggles the timer on the open ticket (legacy
		// parity), outside fields; `/` focuses the search.
		function onKey(event: KeyboardEvent) {
			if (event.key === 't' || event.key === 'T') {
				const target = event.target as HTMLElement | null;
				if (
					target &&
					(target.tagName === 'INPUT' ||
						target.tagName === 'TEXTAREA' ||
						target.tagName === 'SELECT' ||
						target.isContentEditable)
				) {
					return;
				}
				event.preventDefault();
				void toggleTimer(selectedTicketId());
				return;
			}
			if (event.key !== '/') return;
			const target = event.target as HTMLElement | null;
			if (
				target &&
				(
					target.tagName === 'INPUT' ||
					target.tagName === 'TEXTAREA' ||
					target.tagName === 'SELECT' ||
					target.isContentEditable
				)
			) {
				return;
			}
			event.preventDefault();
			searchEl?.focus();
		}
		window.addEventListener('keydown', onKey);
		return () => {
			stopSchemeWatch?.();
			timerSub();
			stopPolling();
			clearInterval(stopDataPolling);
			ticketStream.close();
			if (ticker) clearInterval(ticker);
			window.removeEventListener('keydown', onKey);
		};
	});

	async function signOut() {
		await api.signOut();
		await goto('/login');
	}

	// + NEW TICKET (legacy topbar chrome): the modal collects the fields
	// and POSTs /v1/tickets; the frame then invalidates (list + counts)
	// and jumps to the created ticket.
	let showNewTicket = $state(false);
	let clients = $state<ClientRow[]>([]);

	async function openNewTicket() {
		// Legacy TicketForm was fed the live client list (refreshClients
		// after client saves + the 30s poll) - fetch fresh every open so
		// a client created moments ago is selectable.
		try {
			clients = await api.clients();
		} catch {
			/* keep the last list - the modal stays usable */
		}
		showNewTicket = true;
	}

	async function onTicketCreated(id: string) {
		showNewTicket = false;
		await invalidateAll();
		await goto(`/tickets/${id}`);
	}

	let menuOpen = $state(false);

	// The sidebar: the 28px icon rail (queues for all staff, the system
	// icon superuser-only) is the tab switcher; the 340px drawer shows one
	// tab at a time and its head is the current tab's title (queues |
	// settings). The queue is the app's home, so the drawer opens by
	// default on the queues tab. The highlighted settings row IS the URL
	// (/settings/<panel>); clients + self-registration open the /clients
	// page (the legacy view state, ported as a route).
	let drawerOpen = $state(true);
	// svelte-ignore state_referenced_locally — seeded once from the URL (the queue is the app's home; /settings/* opens on the settings tab)
	let drawerTab = $state<'queues' | 'time' | 'settings'>(page.url.pathname.startsWith('/settings/') ? 'settings' : 'queues');
	// The queue rail (drawer queues tab): the selection is URL-driven, so
	// the rail and the card list (which read the same URL) always agree.
	const rail = $derived(parseRail(page.url.searchParams));
	const railCounts = $derived(
		me ? queueCounts(data.tickets, me.user.id) : { byStatus: {}, byClient: {}, mine: 0 }
	);
	function railHref(sel: RailSel): string {
		if (sel.kind === 'status') return `/?status=${sel.status}`;
		if (sel.kind === 'client') return `/?client=${encodeURIComponent(sel.clientId)}`;
		if (sel.kind === 'mine') return '/?mine=1';
		return '/';
	}
	function selectRail(sel: RailSel) {
		// navigate only when the selection changes (no history spam)
		if (JSON.stringify(sel) !== JSON.stringify(rail)) goto(railHref(sel));
	}
	let showProfile = $state(false);
	const drawerPanel = $derived(
		page.url.pathname.startsWith('/settings/')
			? page.url.pathname.slice('/settings/'.length) as DrawerPanel
			: null
	);

	// The URL-selected ticket feeds the settings surfaces that preview or
	// test against it (automation) — the shared store mirrors the legacy
	// WorkspaceView selectedId prop drill-down.
	$effect(() => {
		const id = selectedTicketId();
		if (id) selectedTicket.set(id);
	});

	function openPanel(panel: DrawerPanel) {
		if (panel === 'clients' || panel === 'selfReg') {
			void goto('/clients');
			return;
		}
		void goto(`/settings/${panel}`);
	}
</script>

{#if !me && data.setupRequired}
	<SetupForm />
{:else if /^\/invite\/[^/]+$/.test(page.url.pathname)}
	{@render children()}
{:else if me && isStaff && me.user.mfaRequired}
	<MfaSetupView user={me.user} onDone={() => void invalidateAll()} />
{:else if me && me.user.role === 'contact'}
	<PortalView
		user={me.user}
		primaryClient={me.primaryClient}
		onSignedOut={() => void signOut()}
	/>
{:else if me && isStaff}
	<div class="shell">
		<header class="topbar">
			<div class="topbar-left">
				<span class="wordmark">
					kip<span class="accent">p</span>le
						</span>
				<span class="topbar-sub">workspace</span>
			</div>
			<div class="topbar-search">
				<input
					bind:this={searchEl}
					value={$searchStore}
					oninput={(event) =>
						searchStore.set((event.currentTarget as HTMLInputElement).value)}
					placeholder="search tickets and contacts…  ( / )"
					aria-label="search tickets"
				/>
			</div>
			<div class="topbar-right">
				<NotificationBell />
				{#if $activeTimer.entry}
					<button
						class="timer-chip"
						title="stop timer (T)"
						onclick={() => void toggleTimer(selectedTicketId())}
					>
						TIMER {#if $activeTimer.number}#{$activeTimer.number}{/if} · {formatClock((now - new Date($activeTimer.entry.startedAt).getTime()) / 1000)}
					</button>
				{/if}
				<button class="new-ticket" onclick={() => void openNewTicket()}>+ new ticket</button>
				<div class="user-chip-wrap">
					<button
						class="avatar"
						aria-label="profile"
						title={`${me.user.name} · ${me.user.role}`}
						onclick={() => (menuOpen = !menuOpen)}
					>
						{#if me.user.image && avatarOk}
							<img src="/v1/me/avatar" alt="" onerror={() => (avatarOk = false)} />
						{:else}
							{initialsOf(me.user.name)}
						{/if}
					</button>
					{#if menuOpen}
						<span class="menu-scrim" onclick={() => (menuOpen = false)}></span>
						<div class="user-menu">
							<button class="menu-profile" onclick={() => { menuOpen = false; showProfile = true; }}>profile</button>
							<label class="menu-row">
								<span>theme (default = company setting)</span>
								<select bind:value={theme} onchange={() => changeTheme(theme)}>
									{#each themeOptions as option (option)}
										<option value={option.id}>{option.label}</option>
									{/each}
								</select>
							</label>
							<label class="menu-row">
								<span class="presence-label">
									<span class="presence-dot" class:list={[`dot-${presence}`]}></span>
									presence
								</span>
								<select bind:value={presence} onchange={() => changePresence(presence)}>
									{#each PRESENCE_VALUES as value (value)}
										<option value={value}>{value}</option>
									{/each}
								</select>
							</label>
							<button class="menu-signout" onclick={() => void signOut()}>sign out</button>
						</div>
					{/if}
				</div>
			</div>
		</header>
		<div class="body" class:body-rail={isStaff} class:body-drawer={isStaff && drawerOpen}>
		{#if isStaff}
		<aside class="settings-rail">
			<button class="settings-rail-btn" class:open={drawerOpen && drawerTab === 'queues'} aria-label="queues" title="queues" onclick={() => {
				if (drawerOpen && drawerTab === 'queues') {
					drawerOpen = false;
				} else {
					drawerOpen = true;
					drawerTab = 'queues';
				}
			}}>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6v12" /><path d="M12 6v12" /><path d="M18 6v12" /></svg>
			</button>
			<button class="settings-rail-btn" class:open={drawerOpen && drawerTab === 'time'} aria-label="time" title="time" onclick={() => {
				if (drawerOpen && drawerTab === 'time') {
					drawerOpen = false;
				} else {
					drawerOpen = true;
					drawerTab = 'time';
				}
			}}>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7" /><path d="M12 8v4l2.5 2" /></svg>
			</button>
			{#if isSuperuser}
				<button class="settings-rail-btn" class:open={drawerOpen && drawerTab === 'settings'} aria-label="system" title="system" onclick={() => {
					if (drawerOpen && drawerTab === 'settings') {
						drawerOpen = false;
					} else {
						drawerOpen = true;
						drawerTab = 'settings';
					}
				}}>
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 4v16" /><path d="M12 4v16" /><path d="M18 4v16" /><path d="M3.5 10h5" /><path d="M9.5 15h5" /><path d="M15.5 7h5" /></svg>
				</button>
			{/if}
		</aside>
		{/if}
		{#if isStaff && drawerOpen}
		<div class="settings-drawer">
			<div class="drawer-head">
				<button class="drawer-collapse" aria-label="collapse" title="collapse" onclick={() => (drawerOpen = false)}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 17l-5-5 5-5" /><path d="M18 17l-5-5 5-5" /></svg></button>
				<span class="drawer-title">{drawerTab === 'time' ? 'time' : drawerTab === 'settings' ? 'settings' : 'queues'}</span>
			</div>
			{#if drawerTab === 'queues'}
				<QueueRail
				rail={rail}
				onrail={selectRail}
				counts={railCounts}
				clients={data.clients}
				/>
				{:else if drawerTab === 'time'}
				<TimeSection clients={data.clients} staff={data.staff} />
				{:else}
				<SettingsDrawer current={drawerPanel} onOpen={(panel) => openPanel(panel)} />
			{/if}
		</div>
		{/if}
			<main class="main">
				{@render children()}
			</main>
		</div>
		<Statusbar
			presence={presence}
			instanceName={me.instanceName}
			userEmail={me.user.email}
		/>
	</div>
	{#if showProfile && me}
		<SettingsPanel
			user={me.user}
			ssoEnabled={me.ssoEnabled}
			onProfileSaved={() => void invalidateAll()}
			onClose={() => (showProfile = false)}
		/>
	{/if}
	{#if showNewTicket}
		<NewTicket
			clients={clients}
			onclose={() => (showNewTicket = false)}
			oncreated={(id) => void onTicketCreated(id)}
		/>
	{/if}
{:else if !me}
	<LoginView />
	{:else}
	{@render children()}
{/if}
