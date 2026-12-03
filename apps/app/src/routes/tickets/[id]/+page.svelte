<script lang="ts">
  import { invalidateAll } from '$app/navigation'
  import { api, ApiError } from '$lib/api-client'
  import { formatDateTime, timeAgo } from '$lib/format'
  import type { PageData } from '../$types'

  let { data }: { data: PageData } = $props()
  const ticket = data.ticket
  const isContact = data.me?.user.role === 'contact'

  let body = $state('')
  // contacts are forced public by the API; the toggle is staff-only
  let kind = $state<'public' | 'internal'>('public')
  let busy = $state(false)
  let error = $state('')

  async function send(event: Event) {
    event.preventDefault()
    if (body.trim().length === 0) return
    busy = true
    error = ''
    try {
      await api.addUpdate(ticket.id, kind, body.trim())
      body = ''
      await invalidateAll()
    } catch (err: unknown) {
      error =
        err instanceof ApiError ? `Reply failed (${err.status}). Try again.` : 'Reply failed. Try again.'
      busy = false
    }
  }
</script>

<a class="back" href="/">← all tickets</a>
<div class="detail-head">
  <h1>#{ticket.number} — {ticket.subject}</h1>
  <span class="chip st-{ticket.status}">{ticket.status}</span>
  <span class="prio pr-{ticket.priority}">{ticket.priority}</span>
</div>
<p class="meta">
  {ticket.clientName ?? 'unknown client'}
  {#if ticket.assignedName} · assigned to {ticket.assignedName}{/if} · created
  {formatDateTime(ticket.createdAt)} · updated {timeAgo(ticket.updatedAt)} ago
</p>

<div class="thread">
  {#each ticket.updates as update (update.id)}
    <div class="update">
      <div class="update-head">
        <span class="kind" class:internal={update.kind === 'internal'}>{update.kind}</span>
        <span>{update.authorName ?? 'unknown'}</span>
        <time>{formatDateTime(update.createdAt)}</time>
      </div>
      <div class="rich-text">@html update.body</div>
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
