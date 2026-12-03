<script lang="ts">
    import { goto } from '$app/navigation'
  import { onMount, type Snippet } from 'svelte'
  import { api } from '$lib/api-client'
  import { applyTheme, readStoredTheme } from '$lib/theme'
  import type { PageData } from './$types'
  import '../app.css'

  let { data, children }: { data: PageData; children: Snippet } = $props()
  const me = data.me
  const isStaff = me ? me.user.role !== 'contact' : false
  const name = me?.instanceName ?? 'Kipple'

  // Presence rides the SSE stream (M2 = presence parity, the M1 endpoint).
  let online = $state(false)

  onMount(() => {
    if (me) {
      applyTheme({
        theme: me.preferences.theme ?? me.agentDefaultTheme,
        colorMode: me.preferences.colorMode,
      })
    } else {
      const stored = readStoredTheme()
      if (stored) applyTheme(stored)
    }
    if (!isStaff) return
    const source = new EventSource('/events')
    source.addEventListener('hello', () => {
      online = true
    })
    source.addEventListener('presence', (event) => {
      try {
        const frame = JSON.parse((event as MessageEvent).data) as {
          userId: string
          presence: string
        }
        online = frame.userId === me.user.id && frame.presence !== 'offline'
      } catch {
        /* malformed frame — ignore */
      }
    })
    source.onerror = () => {
      online = false
    }
    return () => {
      source.close()
    }
  })

  async function signOut() {
    await api.signOut()
    await goto('/login')
  }
</script>

{#if me && isStaff}
  <div class="shell">
    <header class="topbar">
      <span class="wordmark">{#each [...name] as ch, i (ch + i)}
        <span class:cap={ch !== ch.toLowerCase() && ch !== ' '}>{ch}</span
        >
      {/each}</span>
      <div class="topbar-right">
        <span class="presence" class:online={online}>{online ? 'connected' : 'reconnecting'}</span>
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
