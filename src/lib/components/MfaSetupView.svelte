<script lang="ts">
// Two-factor setup (legacy MfaSetupView, parity C-F): the mandatory TOTP
// enrollment after an invited account signs up - password confirm, key +
// backup codes, 6-digit verify. Labels = legacy EN bytes, inlined.
	import { ApiError, api, type SessionUser } from '$lib/api-client';

	type Step = 'password' | 'confirm' | 'done';

	let { user, onDone }: { user: SessionUser; onDone: () => void } = $props();

	let step = $state<Step>('password');
	let password = $state('');
	let code = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let totpURI = $state<string | null>(null);
	let backupCodes = $state<string[] | null>(null);

	async function enroll() {
		if (busy) return;
		busy = true;
		error = null;
		try {
			const res = await api.enableTwoFactor(password);
			totpURI = res.totpURI ?? null;
			backupCodes = res.backupCodes ?? null;
			step = 'confirm';
		} catch (err) {
			error = err instanceof ApiError ? err.message : 'failed to start two-factor setup';
		} finally {
			busy = false;
		}
	}

	async function verify() {
		if (busy) return;
		busy = true;
		error = null;
		try {
			await api.verifyTwoFactor(code);
			step = 'done';
		} catch (err) {
			error = err instanceof ApiError ? err.message : 'invalid code, try again';
		} finally {
			busy = false;
		}
	}

	function onCodeInput(event: Event) {
		const el = event.target as HTMLInputElement;
		const clean = el.value.replace(/[^0-9]/g, '').slice(0, 6);
		if (el.value !== clean) el.value = clean;
		code = clean;
	}

	function selectKey(event: Event) {
		(event.target as HTMLTextAreaElement).select();
	}
</script>

<div class="auth-center">
	<div class="auth-card">
		<div class="auth-kicker">two-factor setup</div>
		<p class="auth-lead">This account was created from an invitation, so two-factor authentication is required before you can sign in normally.</p>
		{#if error}
		<div class="auth-error">{error}</div>
		{/if}
		{#if step === 'password'}
			<div class="auth-space">
				<p class="auth-text">Confirm your password ({user.email}) to set up an authenticator app.</p>
				<input class="auth-input" type="password" placeholder="your password" aria-label="password" bind:value={password} />
				<button class="auth-btn" disabled={busy || !password} onclick={() => void enroll()}>continue</button>
			</div>
		{:else if step === 'confirm'}
			<div class="auth-space">
				<p class="auth-text">Add this key to your authenticator app (Google Authenticator, 1Password, …), then enter the 6-digit code it shows.</p>
				{#if totpURI}
				<textarea class="auth-input auth-key" rows="3" readonly onfocus={selectKey}>{totpURI}</textarea>
				{/if}
				{#if backupCodes && backupCodes.length > 0}
				<div>
					<div class="auth-label">backup codes — save these, each works once</div>
					<div class="auth-codes">{backupCodes.join('\n')}</div>
				</div>
				{/if}
				<input class="auth-input" placeholder="6-digit code" inputmode="numeric" maxlength="6" aria-label="code" oninput={onCodeInput} />
				<button class="auth-btn" disabled={busy || code.length !== 6} onclick={() => void verify()}>verify</button>
			</div>
		{:else}
			<div class="auth-space">
				<p class="auth-text-ok">Two-factor authentication is on.</p>
				<button class="auth-btn" onclick={onDone}>open workspace</button>
			</div>
		{/if}
	</div>
</div>
