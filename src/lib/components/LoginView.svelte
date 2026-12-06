<script lang="ts">
// Two-pane login (legacy LoginView, R-04): the client branding rail
// (email-resolved, debounced) + sign-in — client = magic link +
// self-registration, agent = password + optional email link. Labels =
// legacy i18n EN bytes (login.*), inlined. Square corners per the frame
// (no rounding class exists in the legacy login markup).
//
// Rendered from the /login route AND from the root layout for any
// unauthenticated URL (legacy App mode 'login' → LoginView on every
// path); first-run setup takes precedence (mode 'setup' in the legacy).
import { goto, invalidateAll } from '$app/navigation';

import { ApiError, api } from '$lib/api-client';

type Mode = 'client' | 'agent';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const STEPS = [
{
title: 'enter your work email',
desc: 'The one your IT team knows. We look up your company as you type.'
},
{ title: 'we email a link', desc: 'One-time. No password, nothing to remember or rotate.' },
{ title: "you're in", desc: 'Your requests, live updates, and new requests — one view.' }
];

let mode = $state<Mode>('client');
let email = $state('');
let password = $state('');
let error = $state<string | null>(null);
let busy = $state(false);
let sentTo = $state<string | null>(null);
let branding = $state<{
clientName: string | null;
logoUrl: string | null;
selfRegister: boolean
} | null>(null);
let logoBroken = $state(false);
let selfRegName = $state('');

// The left branding rail shows the client's own name + logo once the
// email matches a known portal contact. Debounced; invalid emails fall
// back to the default KIPPLE monogram. The logo src comes pre-resolved
// from the API (external URL as-is, uploaded logo via /v1/portal/logo).
$effect(() => {
const value = email.trim();
if (mode !== 'client' || !EMAIL_RE.test(value)) {
branding = null;
logoBroken = false;
selfRegName = '';
return;
}
let live = true;
const timer = setTimeout(() => {
void (async () => {
try {
const result = await api.portalBranding(value);
if (live) branding = result;
} catch {
if (live) branding = null;
}
})();
}, 300);
return () => {
live = false;
clearTimeout(timer);
};
});

async function done() {
await invalidateAll();
await goto('/');
}

async function submit(event: Event) {
event.preventDefault();
busy = true;
error = null;
try {
if (mode === 'client') {
await api.requestMagicLink(email);
sentTo = email;
} else {
await api.signIn(email, password);
await done();
return;
}
} catch (err) {
error = err instanceof ApiError ? err.message : 'sign-in failed';
} finally {
busy = false;
}
}

async function requestLink() {
busy = true;
error = null;
try {
// Agent workspace sign-in via email link (issue #98): the API only
// actually sends one when the account opted in via profile settings —
// the response shape is identical either way (no enumeration).
await api.requestMagicLink(email, '/');
sentTo = email;
} catch (err) {
error = err instanceof ApiError ? err.message : 'sign-in failed';
} finally {
busy = false;
}
}

async function createAccount() {
busy = true;
error = null;
try {
// Account creation is idempotent and silent (always {status:true}).
// The magic-link request right after is the only mail that goes out,
// and only when the account is a portal contact (the server-side
// gate decides; unknown emails and staff get nothing).
await api.selfRegister(email, selfRegName);
await api.requestMagicLink(email);
sentTo = email;
} catch (err) {
error = err instanceof ApiError ? err.message : 'account creation failed';
} finally {
busy = false;
}
}

function switchMode(next: Mode) {
mode = next;
error = null;
sentTo = null;
}

const clientName = $derived(branding?.clientName ?? 'KIPPLE');
</script>

<div class="login">
<aside class="login-rail">
{#if branding?.logoUrl && !logoBroken}
<img src={branding.logoUrl} alt="" onerror={() => (logoBroken = true)} class="login-logo" />
{:else}
<div class="login-logo login-logo-mono">{clientName.charAt(0).toUpperCase()}</div>
{/if}
<h1 class="login-rail-name">{clientName}</h1>
<div class="login-rail-sub">client portal</div>
<div class="login-rail-rule"></div>
<p class="login-tagline">
Your requests, in one place. Sign in with the email your IT team knows — no password, just a
one-time link.
</p>
<div class="login-powered">
powered by <span>KIPPLE</span>
</div>
</aside>

<div class="login-main">
<div class="login-card">
<div class="login-kicker">support center</div>
<h2 class="login-hero">WELCOME TO YOUR SUPPORT PORTAL</h2>
<p class="login-intro">
File a request, follow it, and read every public update in one place. Each request gets a
ticket number you can quote, and everything is tied to the email your IT team knows.
</p>

{#if mode === 'client'}
<div class="login-steps">
{#each STEPS as step, index (index)}
<div class="login-step" class:login-step-mid={index === 1} class:login-step-last={index === 2}>
<div class="login-step-num">step {index + 1}</div>
<div class="login-step-title">{step.title}</div>
<p class="login-step-desc">{step.desc}</p>
</div>
{/each}
</div>
{/if}

{#if sentTo}
<div class="login-sent">
<p>
A sign-in link was sent to <b class="login-sent-email">{sentTo}</b>.
</p>
<p class="login-sent-note">
{mode === 'agent'
? 'A link is only sent if you enabled magic-link login in your profile settings. It expires in 10 minutes and works only once.'
: 'Check your inbox. The link expires in 10 minutes and works only once.'}
</p>
</div>
{:else if mode === 'client'}
<form class="login-form" onsubmit={submit}>
<input
type="email"
required
bind:value={email}
placeholder="you@company.com"
aria-label="email"
class="login-input"
/>
{#if error}
<p class="login-error">{error}</p>
{/if}
<button type="submit" disabled={busy} class="login-submit">
{busy ? 'WORKING…' : 'EMAIL ME A LOGIN LINK'}
</button>
</form>
{:else}
<form class="login-form" onsubmit={submit}>
<input
type="email"
required
bind:value={email}
placeholder="you@company.com"
aria-label="email"
class="login-input"
/>
<input
type="password"
required
bind:value={password}
placeholder="password"
aria-label="password"
class="login-input login-input-mt"
/>
{#if error}
<p class="login-error">{error}</p>
{/if}
<button type="submit" disabled={busy} class="login-submit">{busy ? 'WORKING…' : 'SIGN IN'}</button>
<button type="button" onclick={() => void requestLink()} disabled={busy} class="login-linkbtn">
sign in with email link
</button>
<p class="login-linknote">only sent if you enabled magic-link login in your profile settings</p>
</form>
{/if}

<div class="login-divider"></div>

{#if mode === 'client'}
<div class="login-foot">
<div class="login-foot-left">
<span class="login-newhere">new here?</span>
<button
type="button"
onclick={() => void createAccount()}
disabled={busy || !branding?.selfRegister || !email.trim() || !selfRegName.trim()}
class="login-create"
>
create an account
</button>
</div>
<button type="button" onclick={() => switchMode('agent')} class="login-switch">
staff / agent sign in
</button>
</div>
{#if branding?.selfRegister}
<input
bind:value={selfRegName}
placeholder="your name"
aria-label="name"
class="login-input login-name"
/>
{/if}
{:else}
<div class="login-foot">
<button type="button" onclick={() => switchMode('client')} class="login-switch">
client sign in
</button>
</div>
{/if}
</div>
</div>
</div>