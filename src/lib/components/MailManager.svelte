<script lang="ts">
// Outbound mail settings (legacy MailManager): the provider picker
// (generic smtp / microsoft 365), the per-provider fields with masked
// credential handling (a blank password/secret keeps the stored value),
// a test connection, and an outbox test send against the SAVED config.
import { onMount } from 'svelte';
import { api, type EmailSettingsInput, type ProviderStatusView } from '$lib/api-client';

let {
	onClose,
	embedded = false
}: {
	onClose: () => void;
	embedded?: boolean;
} = $props();

let provider = $state<'smtp' | 'm365'>('smtp');
let domain = $state('kipple.local');

// smtp fields (port stays a string so the input can be blank while editing)
let host = $state('');
let port = $state('587');
let secure = $state(false);
let startTls = $state(true);
let from = $state('');
let fromName = $state('');
let authUser = $state('');
let authPass = $state('');

// m365 fields
let tenant = $state('');
let clientId = $state('');
let secret = $state('');
let sender = $state('');
let mode = $state<'graph' | 'smtp'>('graph');

// Masked-credential flags from the loaded view: when true, a blank
// password/secret field shows the "keep the stored value" hint.
let hasStoredAuth = $state(false);
let hasStoredSecret = $state(false);

let busy = $state(false);
let error = $state<string | null>(null);
let notice = $state<string | null>(null);
let testStatus = $state<ProviderStatusView | null>(null);
let testTo = $state('');
let testSent = $state<string | null>(null);

onMount(() => {
	api
		.emailSettings()
		.then((s) => {
			domain = s.domain;
			if (s.smtp) {
				host = s.smtp.host;
				port = String(s.smtp.port);
				secure = s.smtp.secure;
				startTls = s.smtp.startTls;
				from = s.smtp.from;
				fromName = s.smtp.fromName;
				hasStoredAuth = s.smtp.hasAuth;
			}
			if (s.m365) {
				tenant = s.m365.tenantId;
				clientId = s.m365.clientId;
				sender = s.m365.senderAddress;
				mode = s.m365.mode;
				hasStoredSecret = s.m365.hasSecret;
			}
			if (s.provider === 'm365') provider = 'm365';
			else if (s.provider === 'smtp') provider = 'smtp';
		})
		.catch((err: unknown) => {
			error = err instanceof Error ? err.message : 'failed to load mail settings';
		});
});

// Form -> save/test payload. A blank password/client secret is sent as
// "keep the stored value" (the API resolves that against the stored
// identity); validation errors throw and surface in the error banner.
function payload(): EmailSettingsInput {
	const trimmed = {
		domain: domain.trim(),
		host: host.trim(),
		port: port.trim(),
		from: from.trim(),
		fromName: fromName.trim(),
		authUser: authUser.trim(),
		authPass: authPass.trim(),
		tenant: tenant.trim(),
		clientId: clientId.trim(),
		secret: secret.trim(),
		sender: sender.trim()
	};
	const portValue = trimmed.port === '' ? 587 : Number(trimmed.port);
	if (provider === 'm365') {
		if (!trimmed.tenant || !trimmed.clientId || !trimmed.sender) {
			throw new Error('tenant id, client id, and sender address are required');
		}
		return {
			domain: trimmed.domain,
			provider: 'm365',
			smtp: null,
			m365: {
				tenantId: trimmed.tenant,
				clientId: trimmed.clientId,
				...(trimmed.secret ? { clientSecret: trimmed.secret } : {}),
				senderAddress: trimmed.sender,
				mode
			}
		};
	}
	if (!trimmed.host || !trimmed.from) throw new Error('host and from address are required');
	if (!Number.isInteger(portValue) || portValue < 1 || portValue > 65535) {
		throw new Error('port must be a whole number between 1 and 65535');
	}
	return {
		domain: trimmed.domain,
		provider: 'smtp',
		m365: null,
		smtp: {
			host: trimmed.host,
			port: portValue,
			secure,
			startTls,
			from: trimmed.from,
			...(trimmed.fromName ? { fromName: trimmed.fromName } : {}),
			auth: trimmed.authUser
				? {
						username: trimmed.authUser,
						...(trimmed.authPass ? { password: trimmed.authPass } : {})
					}
				: null
		}
	};
}

async function save(): Promise<void> {
	busy = true;
	error = null;
	notice = null;
	try {
		const res = await api.saveEmailSettings(payload());
		domain = res.domain;
		if (res.smtp) hasStoredAuth = res.smtp.hasAuth;
		if (res.m365) hasStoredSecret = res.m365.hasSecret;
		notice = 'saved';
	} catch (err) {
		error = err instanceof Error ? err.message : 'mail settings action failed';
	} finally {
		busy = false;
	}
}

async function testConnection(): Promise<void> {
	busy = true;
	error = null;
	testStatus = null;
	try {
		testStatus = await api.testEmailConnection(payload());
	} catch (err) {
		error = err instanceof Error ? err.message : 'mail settings action failed';
	} finally {
		busy = false;
	}
}

// Test send uses the SAVED configuration (it goes through the outbox), not
// the form — save first, then send a test.
async function testSend(): Promise<void> {
	const to = testTo.trim();
	busy = true;
	error = null;
	testSent = null;
	try {
		const res = await api.outboxTestSend(to);
		testSent = `test queued (${res.id})`;
	} catch (err) {
		error = err instanceof Error ? err.message : 'mail settings action failed';
	} finally {
		busy = false;
	}
}
</script>

<div
	class:mgmt={embedded}
	class:modal-scrim={!embedded}
	onmousedown={embedded ? undefined : onClose}
>
	<div
		class:mgmt-scroll={embedded}
		class:defaults-modal={!embedded}
		onmousedown={embedded ? undefined : (event) => event.stopPropagation()}
	>
		<header class="mgmt-header">
			<div class="mgmt-head">outbound mail</div>
			<button class="m-btn-dim" onclick={onClose}>close</button>
		</header>

		{#if error}
			<div class="mgmt-alert mgmt-alert-error">{error}</div>
		{/if}
		{#if notice}
			<div class="mgmt-alert mgmt-alert-ok">{notice}</div>
		{/if}

		<div class="mgmt-body">
			<p class="mgmt-note">
				Where Kipple sends outbound mail: ticket updates, magic links, invites, and test
				sends. Configure a provider, save, then verify with a test connection.
			</p>

			<div class="m-row">
				<span class="m-field-label-w32">instance domain</span>
				<input bind:value={domain} class="m-input w52" />
			</div>

			<div class="m-stack-8">
				<span class="mgmt-note">provider</span>
				<div class="m-row">
					<button
						class="m-toggle m-toggle-up"
						class:active={provider === 'smtp'}
						onclick={() => (provider = 'smtp')}
					>
						generic smtp
					</button>
					<button
						class="m-toggle m-toggle-up"
						class:active={provider === 'm365'}
						onclick={() => (provider = 'm365')}
					>
						microsoft 365
					</button>
				</div>
			</div>

			{#if provider === 'smtp'}
				<div class="m-stack-8">
					<div class="m-row">
						<span class="m-field-label-w32">host</span>
						<input bind:value={host} class="m-input w52" />
					</div>
					<div class="m-row">
						<span class="m-field-label-w32">port</span>
						<input type="number" min={1} max={65535} bind:value={port} class="m-input w24" />
					</div>
					<div class="m-row m-gap16">
						<label class="m-check-gap">
							<input type="checkbox" checked={secure} onchange={(event) => (secure = (event.currentTarget as HTMLInputElement).checked)} />
							tls (implicit)
						</label>
						<label class="m-check-gap">
							<input type="checkbox" checked={startTls} onchange={(event) => (startTls = (event.currentTarget as HTMLInputElement).checked)} />
							starttls
						</label>
					</div>
					<div class="m-row">
						<span class="m-field-label-w32">from address</span>
						<input type="email" bind:value={from} class="m-input w52" />
					</div>
					<div class="m-row">
						<span class="m-field-label-w32">from name</span>
						<input bind:value={fromName} class="m-input w52" />
					</div>
					<div class="m-row">
						<span class="m-field-label-w32">auth username</span>
						<input bind:value={authUser} class="m-input w52" />
					</div>
					<div class="m-row">
						<span class="m-field-label-w32">auth password</span>
						<input
							type="password"
							bind:value={authPass}
							placeholder={hasStoredAuth ? 'leave blank to keep the stored value' : ''}
							class="m-input w52"
						/>
					</div>
				</div>
			{:else}
				<div class="m-stack-8">
					<div class="m-row">
						<span class="m-field-label-w32">tenant (directory) id</span>
						<input
							bind:value={tenant}
							placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
							class="m-input w56"
						/>
					</div>
					<div class="m-row">
						<span class="m-field-label-w32">client (application) id</span>
						<input
							bind:value={clientId}
							placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
							class="m-input w56"
						/>
					</div>
					<div class="m-row">
						<span class="m-field-label-w32">client secret</span>
						<input
							type="password"
							bind:value={secret}
							placeholder={hasStoredSecret ? 'leave blank to keep the stored value' : ''}
							class="m-input w56"
						/>
					</div>
					<div class="m-row">
						<span class="m-field-label-w32">sender address</span>
						<input type="email" bind:value={sender} class="m-input w56" />
					</div>
					<div class="m-stack-1 m-pt1">
						<span class="mgmt-note">delivery mode</span>
						<div class="m-row">
							<button
								class="m-toggle"
								class:active={mode === 'graph'}
								onclick={() => (mode = 'graph')}
							>
								microsoft graph
							</button>
							<button
								class="m-toggle"
								class:active={mode === 'smtp'}
								onclick={() => (mode = 'smtp')}
							>
								smtp (oauth2 bearer)
							</button>
						</div>
						<p class="mgmt-note">
							{mode === 'graph'
								? 'Sends via the Microsoft Graph sendMail API. Register an Entra app, grant the Mail.Send application permission with admin consent, and point it at a mailbox it may send as. Full recipe in DEPLOYMENT.md.'
								: 'Sends via Exchange Online SMTP with an OAuth2 bearer. On top of Mail.Send, grant SMTP.SendAsApp (Exchange Online, application permission) and enable SmtpAuthAcceptanceOAuth2 on the sender mailbox. Full recipe in DEPLOYMENT.md.'}
						</p>
					</div>
				</div>
			{/if}

			<div class="m-stack-8 m-divider">
				<div class="m-row-between">
					<span class="mgmt-note">
						test connection
						{#if testStatus}
							<span class:m-note-ok={testStatus.ok} class:m-note-danger={!testStatus.ok}>
								— {testStatus.ok ? 'ok' : 'failed'}: {testStatus.detail}
							</span>
						{/if}
					</span>
					<button class="m-btn" disabled={busy} onclick={() => void testConnection()}>
						test connection
					</button>
				</div>
			</div>

			<div class="m-stack-8">
				<div class="m-row-between">
					<span class="mgmt-note">test send (uses the saved configuration)</span>
					<button class="m-btn" disabled={busy} onclick={() => void testSend()}>
						send a test
					</button>
				</div>
				<input
					type="email"
					bind:value={testTo}
					placeholder="you@company.com"
					class="m-input w52"
				/>
				{#if testSent}
					<div class="m-note-ok">{testSent}</div>
				{/if}
			</div>

			<div class="m-row-end">
				<button class="m-btn" disabled={busy} onclick={() => void save()}>
					{busy ? 'saving…' : 'save'}
				</button>
			</div>
		</div>
	</div>
</div>
