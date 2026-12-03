<script lang="ts">
	import { goto } from '$app/navigation';
	import '../app.css';
	import type { PageData } from './$types';
	import type { ColorMode } from '@kipple/shared';

	import { type Snippet, onMount } from 'svelte';

	import { api } from '$lib/api-client';
	import { applyTheme, readStoredTheme, watchSystemScheme } from '$lib/theme';

	let { data, children }: { data: PageData; children: Snippet } = $props();
	const me = data.me;
	const isStaff = me ? me.user.role !== 'contact' : false;
	const name = me?.instanceName ?? 'Kipple';

	// Presence rides the SSE stream (M2 = presence parity, the M1 endpoint).
	let online = $state(false);

	// Color mode (light-mode queue beat): the toggle applies immediately (device
	// storage) and PATCHes the preference best-effort. 'system' tracks the OS
	// scheme live (old-web parity: watchSystemScheme).
	let mode = $state<ColorMode>(me?.preferences.colorMode ?? 'system');
	let stopSchemeWatch: (() => void) | undefined;

	const currentTheme = me ? (me.preferences.theme ?? me.agentDefaultTheme) : 'console';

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

	onMount(() => {
		if (me) {
			applyChoice(me.preferences.colorMode);
			startSchemeWatch();
		} else {
			const stored = readStoredTheme();
			if (stored) applyTheme(stored);
		}
		if (!isStaff) return;
		const source = new EventSource('/events');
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
			} catch {
				/* malformed frame — ignore */
			}
		});
		source.onerror = () => {
			online = false;
		};
		return () => {
			stopSchemeWatch?.();
			source.close();
		};
	});

	async function signOut() {
		await api.signOut();
		await goto('/login');
	}
</script>

{#if me && isStaff}
	<div class="shell">
		<header class="topbar">
			<span class="wordmark">
				{#each [...name] as ch, i (ch + i)}
					<span class:cap={ch !== ch.toLowerCase() && ch !== ' '}>{ch}</span>
				{/each}
			</span>
			<div class="topbar-right">
				<span class="presence" class:online>{online ? 'connected' : 'reconnecting'}</span>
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
				<span class="user">{me.user.name}</span>
				<button class="ghost" onclick={signOut}>sign out</button>
			</div>
		</header>
		<div class="body">
			<nav class="side">
				<a class="nav-item" href="/" aria-current="page">Tickets</a>
			</nav>
			<main class="main">{@render children()}</main>
		</div>
	</div>
{:else}
	{@render children()}
{/if}
