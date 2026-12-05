<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	import { api, type NotificationRow } from '$lib/api-client';
	import { relativeTime } from '$lib/queue';

	const POLL_MS = 30_000;

	// In-app notification center (the legacy NotificationBell port):
	// 30s poll, unread badge, mark-all-read, click-through to the
	// ticket (marking the item read first). The bell is non-critical —
	// a failed poll keeps the last known state and the next poll
	// retries.
	let open = $state(false);
	let unread = $state(0);
	let items = $state<NotificationRow[]>([]);
	let now = $state(Date.now());
	let wiggling = $state(false);
	let prevUnread = 0;

	async function refresh() {
		try {
			const [count, rows] = await Promise.all([
				api.notificationCount(),
				api.listNotifications(30)
			]);
			// arrival wiggle: one-shot on 0 → positive (legacy bell)
			if (count.unread > 0 && prevUnread === 0) wiggling = true;
			prevUnread = count.unread;
			unread = count.unread;
			items = rows;
			now = Date.now();
		} catch {
			/* non-critical; the next poll retries */
		}
	}

	onMount(() => {
		void refresh();
		const timer = setInterval(() => void refresh(), POLL_MS);
		return () => clearInterval(timer);
	});

	async function markAll() {
		try {
			await api.markNotificationsRead({ all: true });
			await refresh();
		} catch {
			/* ignore — the next poll retries */
		}
	}

	async function openItem(row: NotificationRow) {
		open = false;
		if (!row.read) {
			try {
				await api.markNotificationsRead({ ids: [row.id] });
			} catch {
				/* stays unread; mark-all-read still works */
			}
			void refresh();
		}
		if (row.ticketId) goto(`/tickets/${row.ticketId}`);
	}
</script>

<div class="bell-wrap">
	<button
		class="bell"
		class:unread={unread > 0}
		aria-label="notifications"
		title="notifications"
		onclick={() => (open = !open)}
	>
		<svg
			class="bell-icon"
			class:wiggle={wiggling}
			viewBox="0 0 256 256"
			width="14"
			height="14"
			aria-hidden="true"
			onanimationend={() => (wiggling = false)}
		>
			<path
				d="M128 24c-35.3 0-64 28.7-64 64 0 34.6-12.6 46.5-24 58.7-4.1 4.4-1.2 11.3 4.7 11.3h166.6c5.9 0 8.8-6.9 4.7-11.3C204.6 134.5 192 122.6 192 88c0-35.3-28.7-64-64-64Z"
				fill={unread > 0 ? 'currentColor' : 'none'}
				stroke="currentColor"
				stroke-width="16"
			/>
			<path
				d="M154.7 197.3H101.3c0 14.7 12 26.7 26.7 26.7s26.7-12 26.7-26.7Z"
				fill={unread > 0 ? 'currentColor' : 'none'}
				stroke="currentColor"
				stroke-width="16"
			/>
		</svg>
		{#if unread > 0}
			<span class="bell-count">{unread > 99 ? '99+' : unread}</span>
		{/if}
	</button>
	{#if open}
		<div class="bell-panel">
			<header>
				<span>notifications</span>
				<button class="mark-all" onclick={() => void markAll()}>mark all read</button>
			</header>
			{#if items.length === 0}
				<p class="nothing">nothing yet</p>
			{:else}
				{#each items as row (row.id)}
					<button class="bell-item" class:read={row.read} onclick={() => void openItem(row)}>
						<div class="bell-item-head">
							<span class="bell-event">{row.event}</span>
							<span class="bell-time">{relativeTime(row.createdAt, new Date(now))}</span>
						</div>
						<div class="bell-msg">{row.message}</div>
					</button>
				{/each}
			{/if}
		</div>
	{/if}
</div>
