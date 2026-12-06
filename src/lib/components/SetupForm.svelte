<script lang="ts">
// First-run setup (legacy SetupView, R-05): the instance name + the owner
// account, one form. Submits POST /v1/setup; on success the layout
// re-loads (/me resolves) and the app renders. Labels = legacy i18n EN
// bytes (setup.* + login.*), inlined.
import { goto, invalidateAll } from '$app/navigation';

import { ApiError, api } from '#lib/api-client';

let instanceName = $state('');
let ownerName = $state('');
let ownerEmail = $state('');
let password = $state('');
let error = $state<string | null>(null);
let busy = $state(false);

async function submit(event: Event) {
event.preventDefault();
busy = true;
error = null;
try {
await api.setup({ instanceName, ownerName, ownerEmail, password });
await invalidateAll();
await goto('/');
} catch (err) {
error = err instanceof ApiError ? err.message : 'setup failed';
busy = false;
}
}
</script>

<div class="setup-wrap">
<form class="setup-card" onsubmit={submit}>
<div class="setup-head">
<h1>KIPPLE</h1>
<p>first run — create the instance and owner account</p>
</div>
<label class="setup-field">
<span>instance name</span>
<input bind:value={instanceName} placeholder="Acme Help Desk" required class="setup-input" />
</label>
<label class="setup-field">
<span>your name</span>
<input bind:value={ownerName} placeholder="Your Name" required class="setup-input" />
</label>
<label class="setup-field">
<span>email</span>
<input type="email" bind:value={ownerEmail} placeholder="you@company.com" required class="setup-input" />
</label>
<label class="setup-field">
<span>password</span>
<input
type="password"
bind:value={password}
placeholder="min 8 characters"
minlength="8"
required
class="setup-input"
/>
</label>
{#if error}
<p class="setup-error">{error}</p>
{/if}
<button type="submit" disabled={busy} class="setup-submit">
{busy ? 'CREATING…' : 'SET UP INSTANCE'}
</button>
</form>
</div>