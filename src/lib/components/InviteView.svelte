<script lang="ts">
// Invite accept (legacy InviteView, parity C-F): the pre-auth invite
// status check, the name+password account creation, and the done state
// (sign in, then the mandatory two-factor setup). Labels = legacy EN
// bytes, inlined.
	import { onMount } from 'svelte';

	import { ApiError, api } from '#lib/api-client';

	type State = 'loading' | 'form' | 'dead' | 'done';

	let { token, onSignedOut }: { token: string; onSignedOut: () => void } = $props();

	let state = $state<State>('loading');
	let role = $state('');
	let name = $state('');
	let password = $state('');
	let error = $state<string | null>(null);
	let busy = $state(false);

	onMount(() => {
		api.inviteStatus(token)
			.then((status) => {
				role = status.role;
				state = 'form';
			})
			.catch(() => {
				state = 'dead';
			});
	});

	async function accept() {
		if (busy) return;
		busy = true;
		error = null;
		try {
			await api.acceptInvite({ token, name, password });
			state = 'done';
		} catch (err) {
			error = err instanceof ApiError ? err.message : 'failed to accept the invitation';
		} finally {
			busy = false;
		}
	}
</script>

<div class="auth-center">
	<div class="auth-card">
		<div class="auth-kicker">invitation</div>
		{#if state === 'loading'}
			<p class="auth-text">Checking your invitation…</p>
		{:else if state === 'dead'}
			<p class="auth-text">This invitation is no longer valid — it may have expired, been used, or been revoked.</p>
			<p class="auth-text">Ask the administrator to send a new one.</p>
		{:else if state === 'form'}
			<div class="auth-space">
				<p class="auth-text">You are invited to join as a <span class="auth-role">{role}</span>. Create your account to accept.</p>
				{#if error}
				<div class="auth-error">{error}</div>
				{/if}
				<input class="auth-input" placeholder="full name" aria-label="full name" bind:value={name} />
				<input class="auth-input" type="password" placeholder="choose a password (min 8 characters)" aria-label="password" bind:value={password} />
				<button class="auth-btn" disabled={busy || name.trim().length < 2 || password.length < 8} onclick={() => void accept()}>create account</button>
			</div>
		{:else}
			<div class="auth-space">
				<p class="auth-text-ok">Your account is ready.</p>
				<p class="auth-text">Sign in with your email and the password you just chose, then set up two-factor authentication.</p>
				<button class="auth-btn" onclick={onSignedOut}>go to sign in</button>
			</div>
		{/if}
	</div>
</div>
