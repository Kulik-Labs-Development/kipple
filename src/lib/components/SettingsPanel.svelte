<script lang="ts">
// Profile settings (legacy SettingsPanel): avatar upload, the profile
// fields, the password change, and the self-service magic-link toggle
// (staff only, hidden when org-wide SSO is on).
import { api, type SessionUser } from '#lib/api-client';

let {
	user,
	ssoEnabled,
	onProfileSaved,
	onClose,
	embedded = false
}: {
	user: SessionUser;
	ssoEnabled: boolean;
	onProfileSaved: (patch: { name?: string; email?: string }) => void;
	onClose: () => void;
	embedded?: boolean;
} = $props();

// svelte-ignore state_referenced_locally — profile form drafts seeded once
// from the session prop (legacy useState shape); the panel unmounts on
// section switch, and a derived field would track its source mid-edit
let name = $state(user.name);
// svelte-ignore state_referenced_locally
let email = $state(user.email);
// svelte-ignore state_referenced_locally
let phone = $state(user.phone ?? '');
// svelte-ignore state_referenced_locally
let address = $state(user.address ?? '');
// svelte-ignore state_referenced_locally
let office = $state(user.office ?? '');
let profileBusy = $state(false);
let profileNote = $state<string | null>(null);

// svelte-ignore state_referenced_locally — seeded once; the avatar handlers own the flip
let hasAvatar = $state(user.image !== null);
let avatarBusy = $state(false);
let avatarNote = $state<string | null>(null);
let fileEl: HTMLInputElement | undefined = $state();

let currentPassword = $state('');
let newPassword = $state('');
let confirmPassword = $state('');
let passwordBusy = $state(false);
let passwordNote = $state<string | null>(null);

// Self-service magic-link login (issue #98): staff only, off by default,
// hidden entirely when org-wide SSO is on (the section is not rendered).
// svelte-ignore state_referenced_locally — same profile-draft shape as the fields above
let magicLink = $state(user.magicLinkEnabled);
let magicLinkBusy = $state(false);
let magicLinkNote = $state<string | null>(null);

function saveProfile(): void {
	profileBusy = true;
	profileNote = null;
	api
		.patchProfile({
			name,
			email,
			phone: phone || null,
			address: address || null,
			office: office || null
		})
		.then((res) => {
			onProfileSaved({ name: res.profile.name, email: res.profile.email });
			profileNote = 'saved';
		})
		.catch((err: unknown) => {
			profileNote = err instanceof Error ? err.message : 'saving the profile failed';
		})
		.finally(() => {
			profileBusy = false;
		});
}

function pickAvatar(file: File): void {
	avatarBusy = true;
	avatarNote = null;
	api
		.uploadAvatar(file)
		.then(() => {
			hasAvatar = true;
			avatarNote = 'uploaded';
		})
		.catch((err: unknown) => {
			avatarNote = err instanceof Error ? err.message : 'uploading the avatar failed';
		})
		.finally(() => {
			avatarBusy = false;
			if (fileEl) fileEl.value = '';
		});
}

function removeAvatar(): void {
	avatarBusy = true;
	avatarNote = null;
	api
		.deleteAvatar()
		.then(() => {
			hasAvatar = false;
			avatarNote = 'removed';
		})
		.catch((err: unknown) => {
			avatarNote = err instanceof Error ? err.message : 'removing the avatar failed';
		})
		.finally(() => {
			avatarBusy = false;
		});
}

function changePassword(): void {
	if (newPassword.length < 8) {
		passwordNote = 'new password must be at least 8 characters';
		return;
	}
	if (newPassword !== confirmPassword) {
		passwordNote = 'new password and confirmation do not match';
		return;
	}
	passwordBusy = true;
	passwordNote = null;
	api
		.changePassword({ currentPassword, newPassword })
		.then(() => {
			currentPassword = '';
			newPassword = '';
			confirmPassword = '';
			passwordNote = 'password changed';
		})
		.catch((err: unknown) => {
			passwordNote = err instanceof Error ? err.message : 'changing the password failed';
		})
		.finally(() => {
			passwordBusy = false;
		});
}

function saveMagicLink(enabled: boolean): void {
	magicLinkBusy = true;
	magicLinkNote = null;
	api
		.setMagicLink(enabled)
		.then(() => {
			magicLink = enabled;
			magicLinkNote = enabled ? 'enabled' : 'disabled';
		})
		.catch((err: unknown) => {
			magicLinkNote = err instanceof Error ? err.message : 'saving magic-link settings failed';
		})
		.finally(() => {
			magicLinkBusy = false;
		});
}
</script>

<div
	class:mgmt={embedded}
	class:modal-scrim={!embedded}
	onmousedown={embedded ? undefined : onClose}
>
	<div
		class:mgmt-scroll={embedded}
		class:settings-modal={!embedded}
		onmousedown={embedded ? undefined : (event) => event.stopPropagation()}
	>
		<header class="settings-head">
			<div class="settings-title">settings</div>
			<button class="m-btn-dim-lg" onclick={onClose}>close</button>
		</header>

		<div class="settings-body">
			<section class="settings-section">
				<div class="settings-avatar-row">
					{#if hasAvatar}
						<img
							src="/v1/me/avatar"
							alt="profile picture"
							class="settings-avatar"
							onerror={() => (hasAvatar = false)}
						/>
					{:else}
						<span class="settings-avatar-fallback">
							{user.name.slice(0, 1) || '?'}
						</span>
					{/if}
					<div class="settings-avatar-btns">
						<button class="m-btn-lg" disabled={avatarBusy} onclick={() => fileEl?.click()}>
							{hasAvatar ? 'replace picture' : 'upload picture'}
						</button>
						{#if hasAvatar}
							<button
								class="m-btn-dim-lg"
								disabled={avatarBusy}
								onclick={() => removeAvatar()}
							>
								remove
							</button>
						{/if}
						<input
							bind:this={fileEl}
							type="file"
							accept="image/png,image/jpeg,image/webp,image/gif"
							class="hidden-input"
							onchange={(event) => {
								const file = (event.currentTarget as HTMLInputElement).files?.[0];
								if (file) pickAvatar(file);
							}}
						/>
					</div>
				</div>
				{#if avatarNote}
					<p class="m-note">{avatarNote}</p>
				{/if}
				<p class="m-note">png, jpeg, webp or gif — max 2 MB.</p>
			</section>

			<section class="settings-section">
				<h2 class="settings-h2">profile</h2>
				<div>
					<label class="m-label">name</label>
					<input bind:value={name} class="m-input fw" />
				</div>
				<div>
					<label class="m-label">email</label>
					<input type="email" bind:value={email} class="m-input fw" />
				</div>
				<div>
					<label class="m-label">phone</label>
					<input bind:value={phone} class="m-input fw" />
				</div>
				<div>
					<label class="m-label">address</label>
					<input bind:value={address} class="m-input fw" />
				</div>
				<div>
					<label class="m-label">primary office</label>
					<input bind:value={office} class="m-input fw" />
				</div>
				<div class="m-row">
					<button class="m-btn-lg" disabled={profileBusy} onclick={() => saveProfile()}>
						save profile
					</button>
					{#if profileNote}
						<p class="m-note">{profileNote}</p>
					{/if}
				</div>
			</section>

			<section class="settings-section divider">
				<h2 class="settings-h2">password</h2>
				<div>
					<label class="m-label">current password</label>
					<input type="password" bind:value={currentPassword} class="m-input fw" />
				</div>
				<div>
					<label class="m-label">new password</label>
					<input type="password" bind:value={newPassword} class="m-input fw" />
				</div>
				<div>
					<label class="m-label">confirm new password</label>
					<input type="password" bind:value={confirmPassword} class="m-input fw" />
				</div>
				<div class="m-row">
					<button class="m-btn-lg" disabled={passwordBusy} onclick={() => changePassword()}>
						change password
					</button>
					{#if passwordNote}
						<p class="m-note">{passwordNote}</p>
					{/if}
				</div>
			</section>

			{#if user.role !== 'contact' && !ssoEnabled}
				<section class="settings-section divider">
					<h2 class="settings-h2">magic link login</h2>
					<p class="m-note">
						Sign in to the agent workspace with an email link instead of your password.
						Off by default.
					</p>
					<label class="settings-check">
						<input
							type="checkbox"
							checked={magicLink}
							disabled={magicLinkBusy}
							onchange={(event) =>
								saveMagicLink((event.currentTarget as HTMLInputElement).checked)}
						/>
						enable magic-link sign in
					</label>
					{#if magicLinkNote}
						<p class="m-note">{magicLinkNote}</p>
					{/if}
				</section>
			{/if}
		</div>
	</div>
</div>
