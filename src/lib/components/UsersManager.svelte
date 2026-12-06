<script lang="ts">
// Company settings (legacy UsersManager): the staff list with live
// presence dots (SSE), role + client assignment, direct account creation,
// and the agent-invite block (issue #32: email token links with MFA on
// first login, instance-level allow switch).
import { onMount } from 'svelte';
import {
	api,
	type ClientRow,
	type InviteRow,
	type StaffRow
} from '$lib/api-client';

let {
	onClose,
	embedded = false
}: {
	onClose: () => void;
	embedded?: boolean;
} = $props();

let staff = $state<StaffRow[]>([]);
let clients = $state<ClientRow[]>([]);
let error = $state<string | null>(null);
let busyId = $state<string | null>(null);
let newUser = $state({ name: '', email: '', password: '', role: 'agent' as 'admin' | 'agent' });
let busyAdd = $state(false);
// Agent invites (issue #32): email token links with MFA on first login.
let invites = $state<InviteRow[]>([]);
let invitesEnabled = $state(true);
let newInvite = $state({ email: '', role: 'agent' as 'admin' | 'agent' });
let busyInvite = $state(false);
let busyRevokeId = $state<string | null>(null);

async function refresh(): Promise<void> {
	try {
		const [staffRows, clientRows, inviteRows, inviteSwitch] = await Promise.all([
			api.staff(),
			api.clients(),
			api.listInvites(),
			api.instanceInvites()
		]);
		staff = staffRows;
		clients = clientRows;
		invites = inviteRows;
		invitesEnabled = inviteSwitch.enabled;
		error = null;
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to load users';
	}
}

onMount(() => {
	void refresh();
	// Live presence dots (issue #96): the panel's rows update as agents
	// change presence while the panel is open.
	const source = new EventSource('/v1/events');
	const onPresence = (event: Event) => {
		try {
			const { userId, presence: next } = JSON.parse((event as MessageEvent).data) as {
				userId: string;
				presence: string;
			};
			staff = staff.map((row) => (row.id === userId ? { ...row, presence: next } : row));
		} catch {
			/* malformed frame — ignore */
		}
	};
	source.addEventListener('presence', onPresence);
	return () => {
		source.removeEventListener('presence', onPresence);
		source.close();
	};
});

async function assign(userId: string, clientId: string): Promise<void> {
	busyId = userId;
	error = null;
	try {
		await api.assignUserClient(userId, clientId || null);
		await refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to update user';
	} finally {
		busyId = null;
	}
}

async function addStaff(): Promise<void> {
	busyAdd = true;
	error = null;
	try {
		await api.createUser(newUser);
		newUser = { name: '', email: '', password: '', role: 'agent' };
		await refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to create user';
	} finally {
		busyAdd = false;
	}
}

async function sendInvite(): Promise<void> {
	busyInvite = true;
	error = null;
	try {
		await api.createInvite({ email: newInvite.email.trim(), role: newInvite.role });
		newInvite = { email: '', role: 'agent' };
		await refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to send invitation';
	} finally {
		busyInvite = false;
	}
}

async function revokeInvite(inviteId: string, email: string): Promise<void> {
	if (!window.confirm(`Revoke the invitation for ${email}?`)) return;
	busyRevokeId = inviteId;
	error = null;
	try {
		await api.revokeInvite(inviteId);
		await refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to revoke invitation';
	} finally {
		busyRevokeId = null;
	}
}

async function toggleInvites(enabled: boolean): Promise<void> {
	error = null;
	try {
		await api.setInstanceInvites({ enabled });
		invitesEnabled = enabled;
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to update invitations';
	}
}

async function changeRole(userId: string, name: string, role: string): Promise<void> {
	const current = staff.find((user) => user.id === userId)?.role ?? 'agent';
	if (role !== current && (role === 'superuser' || current === 'superuser')) {
		const ok =
			role === 'superuser'
				? window.confirm(`Make ${name} a superuser?`)
				: window.confirm(
						`Remove superuser from ${name}? The instance must keep at least one superuser.`
					);
		if (!ok) return;
	}
	busyId = userId;
	error = null;
	try {
		await api.setUserRole(userId, role);
		await refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to update user';
	} finally {
		busyId = null;
	}
}

async function remove(userId: string, name: string): Promise<void> {
	if (!window.confirm(`Remove ${name}? They will no longer be able to sign in.`)) return;
	busyId = userId;
	error = null;
	try {
		await api.deleteUser(userId);
		await refresh();
	} catch (err) {
		error = err instanceof Error ? err.message : 'failed to remove user';
	} finally {
		busyId = null;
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
		class:users-modal={!embedded}
		onmousedown={embedded ? undefined : (event) => event.stopPropagation()}
	>
		<header class="mgmt-header">
			<div class="mgmt-head">company settings</div>
			<button class="m-btn-dim" onclick={onClose}>close</button>
		</header>

		{#if error}
			<div class="mgmt-alert mgmt-alert-error">{error}</div>
		{/if}

		<div class="mgmt-body-8">
			<p class="mgmt-note">
				Which client each staff account belongs to. Association only — it does not change
				what staff can see (client restriction is a separate feature).
			</p>

			<div class="m-box">
				<div class="m-box-head">
					<div class="m-box-title">invite a staff account</div>
					<label class="m-invite-toggle">
						<input
							type="checkbox"
							checked={invitesEnabled}
							aria-label="allow invitations"
							onchange={(event) =>
								void toggleInvites((event.currentTarget as HTMLInputElement).checked)}
						/>
						allow invitations
					</label>
				</div>
				{#if invitesEnabled}
					<p class="mgmt-note">
						Sends an email with a one-time link (7 days). The invitee picks a password
						and must set up two-factor authentication on first sign-in.
					</p>
					<div class="m-row-wrap">
						<input
							bind:value={newInvite.email}
							placeholder="email"
							aria-label="invite email"
							class="m-input w52"
						/>
						<select
							bind:value={newInvite.role}
							aria-label="invite role"
							class="m-input"
						>
							<option value="agent">agent</option>
							<option value="admin">admin</option>
						</select>
						<button
							class="m-btn-soft"
							disabled={busyInvite || !newInvite.email.includes('@')}
							onclick={() => void sendInvite()}
						>
							send invite
						</button>
					</div>
					{#if invites.length > 0}
						<ul class="invite-list">
							{#each invites as invite (invite.id)}
								<li class="invite-row">
									<span class="invite-email">{invite.email}</span>
									<span class="invite-role">{invite.role}</span>
									<span class="invite-expiry">
										expires {new Date(invite.expiresAt).toLocaleDateString()}
									</span>
									<button
										class="m-btn-dim"
										disabled={busyRevokeId === invite.id}
										aria-label={`revoke invitation for ${invite.email}`}
										onclick={() => void revokeInvite(invite.id, invite.email)}
									>
										revoke
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				{:else}
					<p class="mgmt-note">
						Invitations are disabled — new accounts can only be created directly.
					</p>
				{/if}
			</div>

			<div class="m-box">
				<div class="m-box-title">add a staff account</div>
				<div class="m-row-wrap">
					<input
						bind:value={newUser.name}
						placeholder="name"
						aria-label="new user name"
						class="m-input w40"
					/>
					<input
						bind:value={newUser.email}
						placeholder="email"
						aria-label="new user email"
						class="m-input w48"
					/>
					<input
						type="password"
						bind:value={newUser.password}
						placeholder="password"
						aria-label="new user password"
						class="m-input w40"
					/>
					<select bind:value={newUser.role} aria-label="new user role" class="m-input">
						<option value="agent">agent</option>
						<option value="admin">admin</option>
					</select>
					<button
						class="m-btn-soft"
						disabled={busyAdd || !newUser.name || !newUser.email || !newUser.password}
						onclick={() => void addStaff()}
					>
						add
					</button>
				</div>
			</div>
			{#if staff.length === 0}
				<p class="mgmt-note">No staff accounts yet.</p>
			{:else}
				<ul class="staff-list">
					{#each staff as user (user.id)}
						<li class="staff-row">
							<span
								class="presence-dot"
								class:list={[`dot-${user.presence ?? 'offline'}`]}
							></span>
							<div class="staff-id">
								<div class="staff-name">
									{user.name}
									{#if user.role !== 'agent'}
										<span class="staff-role">{user.role}</span>
									{/if}
								</div>
								<div class="staff-email">{user.email}</div>
							</div>
							<select
								value={user.role}
								disabled={busyId === user.id}
								aria-label={`role for ${user.name}`}
								title="grant/revoke superuser (superuser only)"
								class="m-input w28"
								onchange={(event) =>
									void changeRole(
										user.id,
										user.name,
										(event.currentTarget as HTMLSelectElement).value
									)}
							>
								<option value="agent">agent</option>
								<option value="admin">admin</option>
								<option value="superuser">superuser</option>
							</select>
							<select
								value={user.clientId ?? ''}
								disabled={busyId === user.id}
								aria-label={`client for ${user.name}`}
								class="m-input w48"
								class:staff-select-dim={!user.clientId}
								onchange={(event) =>
									void assign(user.id, (event.currentTarget as HTMLSelectElement).value)}
							>
								<option value="">no client</option>
								{#each clients as client (client.id)}
									<option value={client.id}>{client.name}</option>
								{/each}
							</select>
							<button
								class="m-btn-dim"
								disabled={busyId === user.id}
								aria-label={`remove ${user.name}`}
								onclick={() => void remove(user.id, user.name)}
							>
								remove
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</div>
</div>
