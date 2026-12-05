<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import '../app.css';
	import type { PageData } from './$types';

	import { type Snippet, onMount } from 'svelte';

	import NewTicket from '$lib/components/NewTicket.svelte';
	import NotificationBell from '$lib/components/NotificationBell.svelte';
	import Statusbar from '$lib/components/Statusbar.svelte';
	import { api, type ClientRow } from '$lib/api-client';
	import {
		initialsOf,
		PRESENCE_VALUES,
		search as searchStore,
		type Presence
	} from '$lib/queue';
	import type { ColorMode, ThemeId } from '$lib/shared';
	// the themes subpath, NOT the $lib/shared barrel: the barrel re-exports the
// node:crypto modules (apiKeys, crypto), which the browser build rejects
// (the legacy @kipple/shared/themes subpath rule, kept across the fold-in)
import { agentThemes } from '$lib/shared/themes';
	import { applyTheme, readStoredTheme, watchSystemScheme } from '$lib/theme';

	let { data, children }: { data: PageData; children: Snippet } = $props();
	const me = data.me;
	const isStaff = me ? me.user.role !== 'contact' : false;
	const name = me?.instanceName ?? 'Kipple';

	// Presence rides the SSE stream (M2 = presence parity, the M1 endpoint).
	let online = $state(false);

	// Color mode (light-mode queue beat): the toggle applies immediately
	// (device storage) and PATCHes the preference best-effort. 'system'
	// tracks the OS scheme live (old-web parity: watchSystemScheme).
	let mode = $state<ColorMode>(me?.preferences.colorMode ?? 'system');
	let stopSchemeWatch: (() => void) | undefined;

	const currentTheme = me ? (me.preferences.theme ?? me.agentDefaultTheme) : 'console';

	// Self-service presence (legacy profile menu): the value is the
	// server row (PATCH /v1/me/presence) — the SSE stream keeps it live.
	let presence = $state<Presence>((me?.user.presence as Presence) ?? 'online');

	// Theme preference (legacy profile menu): 'default' = the company
	// setting (agentDefaultTheme), a concrete id = the personal row.
	let theme = $state<string>(me?.preferences.theme ?? 'default');
	const themeOptions = $derived(['default', ...agentThemes().map((t) => t.id)]);

	// User chip: the uploaded avatar (served by /v1/me/avatar) degrades
	// to an initials chip (legacy Avatar behavior).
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

	function setColorMode(next: ColorMode) {
		mode = next;
		applyChoice(next);
		startSchemeWatch();
		api.savePreferences({ colorMode: next }).catch(() => {
			/* best effort - the device choice is already applied */
		});
	}

	function changeTheme(value: string) {
		theme = value;
		const nextTheme = value === 'default' ? currentTheme : value;
		applyTheme({ theme: nextTheme, colorMode: mode });
		api.savePreferences({ theme: value === 'default' ? null : (value as ThemeId) })
			.then(() => goto(window.location.href))
			.catch(() => {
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

	onMount(() => {
		if (me) {
			applyChoice(me.preferences.colorMode);
			startSchemeWatch();
		} else {
			const stored = readStoredTheme();
			if (stored) applyTheme(stored);
		}
		if (!isStaff) return;
		const source = new EventSource('/v1/events');
		source.addEventListener('hello', () => {
			online = true;
		});
		source.addEventListener('presence', (event) => {
			try {
				const frame = JSON.parse((event as MessageEvent).data) as {
					userId: string;
					presence: string;
				};
				online = frame.userId === me.user.id && frame.presence !== 'offline';
				if (frame.userId === me.user.id && PRESENCE_VALUES.includes(frame.presence as Presence)) {
					presence = frame.presence as Presence;
				}
			} catch {
				/* malformed frame — ignore */
			}
		});
		source.onerror = () => {
			online = false;
		};
		// The `/` shortcut focuses the search (legacy parity), outside
		// fields.
		function onKey(event: KeyboardEvent) {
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
			source.close();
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
		if (clients.length === 0) {
			try {
				clients = await api.clients();
			} catch {
				clients = [];
			}
		}
		showNewTicket = true;
	}

	async function onTicketCreated(id: string) {
		showNewTicket = false;
		await invalidateAll();
		await goto(`/tickets/${id}`);
	}

	let menuOpen = $state(false);
</script>

{#if me && isStaff}
	<div class="shell">
		<header class="topbar">
			<div class="topbar-left">
				<span class="wordmark">
					{#each [...name] as ch, i (ch + i)}
						<span class:cap={ch !== ch.toLowerCase() && ch !== ' '}>{ch}</span>
					{/each}
				</span>
				<span class="topbar-sub">workspace</span>
			</div>
			<div class="topbar-search">
				<input
					bind:this={searchEl}
					value={$searchStore}
					oninput={(event) =>
						searchStore.set((event.currentTarget as HTMLInputElement).value)}
					placeholder="search tickets…  ( / )"
					aria-label="search tickets"
				/>
			</div>
			<div class="topbar-right">
				<span class="presence" class:online={online}>{online ? 'connected' : 'reconnecting'}</span>
				<NotificationBell />
				<button class="new-ticket" onclick={() => void openNewTicket()}>+ new ticket</button>
				<select
					class="ghost"
					aria-label="Color mode"
					value={mode}
					onchange={(event) =>
						setColorMode((event.currentTarget as HTMLSelectElement).value as ColorMode)}
				>
					<option value="light">light</option>
					<option value="dark">dark</option>
					<option value="system">system</option>
				</select>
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
							<label class="menu-row">
								<span>theme (default = company setting)</span>
								<select bind:value={theme} onchange={() => changeTheme(theme)}>
									{#each themeOptions as option (option)}
										<option value={option}>{option === 'default' ? 'default' : option}</option>
									{/each}
								</select>
							</label>
							<label class="menu-row">
								<span class="presence-label">
									<span class="presence-dot" class:dot-{presence}></span>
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
		<div class="body">
			<nav class="side">
				<a class="nav-item" href="/" aria-current="page">Tickets</a>
			</nav>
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
	{#if showNewTicket}
		<NewTicket
			clients={clients}
			onclose={() => (showNewTicket = false)}
			oncreated={(id) => void onTicketCreated(id)}
		/>
	{/if}
{:else}
	{@render children()}
{/if}
