<script lang="ts">
  import { timeAgo } from '$lib/format'
  import type { PageData } from './$types'

  let { data }: { data: PageData } = $props()
  const FILTERS = ['all', 'open', 'pending', 'hold', 'closed'] as const
</script>

<div class="list-head">
  <h1>Tickets</h1>
  <nav class="filters">
    {#each FILTERS as filter (filter)}
      <a href={filter === 'all' ? '/' : `/?status=${filter}`} class:active={filter === data.active}
        >{filter}</a
      >
    {/each}
  </nav>
</div>

{#if data.tickets.length === 0}
  <p class="empty">No tickets{data.active !== 'all' ? ` with status “${data.active}”` : ''}.</p>
{:else}
  <ul class="rows">
    {#each data.tickets as ticket (ticket.id)}
      <li>
        <a class="row" href="/tickets/{ticket.id}">
          <span class="num">#{ticket.number}</span>
          <span class="subject">{ticket.subject}</span>
          <span class="chip st-{ticket.status}">{ticket.status}</span>
          <span class="prio pr-{ticket.priority}">{ticket.priority}</span>
          <time class="upd">{timeAgo(ticket.updatedAt)}</time>
        </a>
      </li>
    {/each}
  </ul>
{/if}
