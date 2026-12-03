<script lang="ts">
  import { goto } from '$app/navigation'
  import { api, ApiError } from '$lib/api-client'

  let email = $state('')
  let password = $state('')
  let busy = $state(false)
  let error = $state('')

  async function submit(event: Event) {
    event.preventDefault()
    busy = true
    error = ''
    try {
      await api.signIn(email, password)
      await goto('/')
    } catch (err) {
      error =
        err instanceof ApiError && err.status === 401
          ? 'Invalid email or password.'
          : 'Sign-in failed. Try again.'
      busy = false
    }
  }
</script>

<div class="login-wrap">
  <form class="card" onsubmit={submit}>
    <h1>Sign in</h1>
    <label
      >email
      <input type="email" bind:value={email} required autocomplete="username" /></label
    >
    <label
      >password
      <input type="password" bind:value={password} required autocomplete="current-password" /></label
    >
    {#if error}<p class="err">{error}</p>{/if}
    <button type="submit" disabled={busy}>{busy ? 'signing in…' : 'sign in'}</button>
  </form>
</div>
