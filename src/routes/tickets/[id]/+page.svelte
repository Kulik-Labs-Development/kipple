<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { PageData } from '../$types';

	import { ApiError, api } from '$lib/api-client';
	import { formatStamp } from '$lib/format';
	import { initialsOf, statusLedClass } from '$lib/queue';

	let { data }: { data: PageData } = $props();
	const ticket = data.ticket;
	const isContact = data.me?.user.role === 'contact';

	let body = $state('');
	// contacts are forced public by the API; the toggle is staff-only
	let kind = $state<'public' | 'internal'>('public');
	let busy = $state(false);
	let error = $state('');

	async function send(event: Event) {
		event.preventDefault();
		if (body.trim().length === 0) return;
		busy = true;
		error = '';
		try {
			await api.addUpdate(ticket.id, kind, body.trim());
			body = '';
			await invalidateAll();
		} catch (err: unknown) {
			error =
				err instanceof ApiError
					? `Reply failed (${err.status}). Try again.`
					: 'Reply failed. Try again.';
			busy = false;
		}
	}
</script>

<div class="page">
<a class="back" href="/">← all tickets</a>
<div class="detail-head">
	<span class="detail-led">
	<span class="dled {statusLedClass(ticket.status)}"></span>
	<span class="dnum">#{ticket.number}</span>
		</span>
<h1>{ticket.subject}</h1>
	</div>
	<p class="meta">
		<span>{ticket.clientName ?? 'unknown client'}</span>
	{#if ticket.alias}
<span>·</span>
<span class="tabular">{ticket.alias}</span>
{/if}
<span>·</span>
<span class="tabular">opened {formatStamp(ticket.createdAt)}</span>
{#each ticket.tags as tag}
<span class="chip">{tag}</span>
{/each}
<span class="prio pr-{ticket.priority}">{ticket.priority}</span>
</p>

<div class="thread">
	{#each ticket.updates as update (update.id)}
		<div class="update" class:internal={update.kind === 'internal'}>
			<div class="update-head">
				<span class="update-stamp">[{formatStamp(update.createdAt)}]</span>
				<span class="update-author">
				{#if update.authorId && update.authorImage}
			<img
			class="update-avatar"
		src="/v1/users/{update.authorId}/avatar"
	alt=""
	onerror={(event) => ((event.currentTarget as HTMLElement).style.display = 'none')}
	/>
	{:else}
	<span class="update-avatar">{initialsOf(update.authorName ?? 'system')}</span>
	{/if}
	{update.authorName ?? 'system'}
	</span>
	{#if update.kind === 'internal'}
	<span class="kind">internal note</span>
	{:else}
	<span class="kind-public">{update.kind}</span>
	{/if}
	</div>
	<div class="rich-text">{update.body}</div>
	</div>
	{/each}
	{#if ticket.updates.length === 0}<p class="empty">No updates yet.</p>{/if}
</div>

<form class="composer" onsubmit={send}>
	<textarea bind:value={body} placeholder="Write an update…" required></textarea>
	<div class="composer-bar">
		{#if !isContact}
			<select bind:value={kind}>
				<option value="public">public reply</option>
				<option value="internal">internal note</option>
			</select>
		{:else}
			<span class="meta">public reply</span>
		{/if}
		<button class="submit" disabled={busy || body.trim().length === 0}>
			{busy ? 'sending…' : 'send'}
		</button>
	</div>
	{#if error}<p class="err">{error}</p>{/if}
</form>
</div>
