<script lang="ts">
// Client portal (legacy PortalView, R-05): the contact-session support
// inbox — request list (status chips + search) + detail (updates, rich
// reply, attachments) + new-request modal. Contact sessions render this
// on EVERY route (legacy App.tsx routing: role === 'contact' → Portal).
// Labels = legacy i18n EN bytes (portal.* + workspace.signOut), inlined.
import { onMount } from 'svelte';

import RichTextEditor from '#lib/components/RichTextEditor.svelte';
import {
api,
type ClientBranding,
type SessionUser,
type TicketDetail,
type TicketRow
} from '#lib/api-client';
import { formatFileSize, formatStamp } from '#lib/format';
import { relativeTime, statusLedClass } from '#lib/queue';
import { stagedUploads, stagedUploadsList } from '#lib/stagedUploads';
import { textOfHtml, toRenderable } from '#lib/rich';

const POLL_MS = 30_000;

const PORTAL_STATUSES = ['all', 'open', 'pending', 'hold', 'closed'] as const;
type StatusFilter = (typeof PORTAL_STATUSES)[number];

const STATUS_LABEL: Record<StatusFilter, string> = {
all: 'all',
open: 'open',
pending: 'pending',
hold: 'hold',
closed: 'closed'
};

let {
user,
primaryClient,
onSignedOut
}: {
user: SessionUser;
primaryClient: {
id: string;
name: string;
domain: string | null;
branding: ClientBranding | null;
} | null;
onSignedOut: () => void;
} = $props();

let tickets = $state<TicketRow[]>([]);
let selectedId = $state<string | null>(null);
let detail = $state<TicketDetail | null>(null);
let statusFilter = $state<StatusFilter>('all');
let search = $state('');
let reply = $state('');
let replyKey = $state(0);
let showNew = $state(false);
let newSubject = $state('');
let newBody = $state('');
let error = $state<string | null>(null);
let busy = $state(false);
let signingOut = $state(false);
let searchEl: HTMLInputElement | undefined = $state();
let fileEl: HTMLInputElement | undefined = $state();
let logoBroken = $state(false);

const clientId = $derived(primaryClient?.id ?? null);
const clientName = $derived(primaryClient?.name ?? 'Support');

// Resolve the portal logo to an <img> src: a full URL stays as-is, a
// storage key becomes the client's logo serve route.
const logoSrc = $derived.by(() => {
if (!primaryClient) return null;
const logo = primaryClient.branding?.logoUrl?.trim();
if (!logo) return null;
if (/^https?:\/\//i.test(logo)) return logo;
return `/v1/clients/${primaryClient.id}/logo`;
});

// Browser chrome: the favicon + title mirror the client branding
// (legacy effect; $effect is client-side, so no SSR guard is needed).
$effect(() => {
const logo = logoSrc;
const name = clientName;
const link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
if (logo) {
const target = link ?? document.createElement('link');
target.rel = 'icon';
target.href = logo;
if (!link) document.head.appendChild(target);
document.title = `${name} · Client Portal`;
} else {
link?.remove();
document.title = 'Kipple';
}
logoBroken = false;
});

function errorMessage(err: unknown, fallback: string): string {
return err instanceof Error && err.message ? err.message : fallback;
}

async function refreshList() {
try {
tickets = await api.tickets();
error = null;
} catch (err) {
error = errorMessage(err, 'failed to load requests');
}
}

async function refreshDetail(id: string) {
try {
detail = await api.ticket(id);
} catch {
detail = null;
}
}

// The selection drives the detail fetch and clears staged uploads.
$effect(() => {
const id = selectedId;
if (id) void refreshDetail(id);
else detail = null;
stagedUploads.clear();
});

onMount(() => {
void refreshList();
// 30s poll (legacy PortalView): the list + the open detail.
const timer = setInterval(() => {
void refreshList();
if (selectedId) void refreshDetail(selectedId);
}, POLL_MS);
function onKey(event: KeyboardEvent) {
if (event.key !== '/') return;
const target = event.target as HTMLElement | null;
if (
target &&
(target.tagName === 'INPUT' ||
target.tagName === 'TEXTAREA' ||
target.tagName === 'SELECT' ||
target.isContentEditable)
) {
return;
}
event.preventDefault();
searchEl?.focus();
}
window.addEventListener('keydown', onKey);
return () => {
clearInterval(timer);
window.removeEventListener('keydown', onKey);
};
});

// Chip counts are queue-wide (unfiltered) so the chips read as a
// breakdown of "your requests", not of the current filter.
const chipCounts = $derived.by(() => {
const base: Record<string, number> = { all: tickets.length };
for (const status of PORTAL_STATUSES) {
if (status !== 'all') base[status] = 0;
}
for (const ticket of tickets) {
if (ticket.status in base) base[ticket.status] += 1;
}
return base;
});

const visible = $derived.by(() => {
const query = search.trim().toLowerCase();
return tickets.filter((ticket) => {
if (statusFilter !== 'all' && ticket.status !== statusFilter) return false;
if (query && !ticket.subject.toLowerCase().includes(query)) return false;
return true;
});
});

async function sendReply() {
const readyIds = stagedUploads.readyIds();
if (!selectedId || stagedUploads.inFlight() || (!textOfHtml(reply) && readyIds.length === 0))
return;
busy = true;
error = null;
const id = selectedId;
try {
await api.addUpdate(id, 'public', reply.trim(), readyIds);
reply = '';
stagedUploads.clear();
replyKey += 1;
if (fileEl) fileEl.value = '';
await Promise.all([refreshDetail(id), refreshList()]);
} catch (err) {
error = errorMessage(err, 'failed to send reply');
} finally {
busy = false;
}
}

async function createTicket(event: Event) {
event.preventDefault();
if (!clientId || !newSubject.trim()) return;
busy = true;
error = null;
try {
const row = await api.createTicket({
clientId,
subject: newSubject.trim(),
body: newBody.trim() || undefined
});
showNew = false;
newSubject = '';
newBody = '';
await refreshList();
selectedId = row.id;
} catch (err) {
error = errorMessage(err, 'failed to create request');
} finally {
busy = false;
}
}

async function signOut() {
signingOut = true;
try {
await api.signOut();
} finally {
onSignedOut();
}
}
</script>

<div class="portal">
<header class="portal-head">
<div class="portal-head-left">
{#if logoSrc && !logoBroken}
<img src={logoSrc} alt="" onerror={() => (logoBroken = true)} class="portal-logo" />
{:else}
<div class="portal-logo portal-logo-mono">{clientName.charAt(0).toUpperCase()}</div>
{/if}
<span class="portal-client">{clientName}</span>
<span class="portal-sub">client portal</span>
</div>
<div class="portal-head-right">
<span class="portal-user">{user.name}</span>
<button onclick={() => void signOut()} disabled={signingOut} class="portal-signout">
sign out
</button>
</div>
</header>

{#if error}
<div class="portal-error-bar">{error}</div>
{/if}

<main class="portal-main">
<section class="portal-list">
<div class="portal-list-head">
<span class="portal-list-title">your requests {tickets.length}</span>
<button onclick={() => (showNew = true)} class="portal-newbtn">+ new request</button>
</div>
<div class="portal-chips">
{#each PORTAL_STATUSES as status (status)}
<button
onclick={() => (statusFilter = status)}
class="portal-chip"
class:active={statusFilter === status}
>
{STATUS_LABEL[status]} {chipCounts[status] ?? 0}
</button>
{/each}
</div>
<input bind:this={searchEl} bind:value={search} placeholder="search ( / )" class="portal-search" />
<div class="portal-list-scroll">
{#if visible.length === 0}
<p class="portal-empty">No requests here.</p>
{:else}
{#each visible as ticket (ticket.id)}
<button
onclick={() => (selectedId = ticket.id)}
class="portal-row"
class:active={selectedId === ticket.id}
>
<span class:list={[statusLedClass(ticket.status), 'portal-led']}></span>
<span class="portal-row-body">
<span class="portal-row-subject">{ticket.subject}</span>
<span class="portal-row-meta">#{ticket.number} · {relativeTime(ticket.updatedAt)}</span>
</span>
</button>
{/each}
{/if}
</div>
</section>

<section class="portal-detail">
{#if detail}
<div class="portal-detail-head">
<h2>{detail.subject}</h2>
<div class="portal-detail-meta">
<span class:list={[statusLedClass(detail.status), 'portal-led']}></span>
<span class="portal-status">
{STATUS_LABEL[detail.status as StatusFilter] ?? detail.status}
{#if detail.status === 'hold' && detail.holdOn} · waiting on {detail.holdOn}{/if}
</span>
<span class="portal-num">#{detail.number}</span>
<span class="portal-opened">opened {formatStamp(detail.createdAt)}</span>
</div>
</div>
<div class="portal-detail-scroll">
{#each detail.updates as update (update.id)}
<div class="portal-update">
<p class="portal-update-meta">
<b>{update.authorName ?? 'Support team'}</b> · <span>{formatStamp(update.createdAt)}</span>
</p>
<div class="rich-text portal-update-body">{@html toRenderable(update.body)}</div>
{#if update.attachments.length > 0}
<div class="portal-attachments">
{#each update.attachments as attachment (attachment.id)}
<a href={`/v1/attachments/${attachment.id}`} download class="portal-attach-chip">
<svg
width="14"
height="14"
viewBox="0 0 24 24"
fill="none"
stroke="currentColor"
stroke-width="2"
stroke-linecap="round"
stroke-linejoin="round"
><path
d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
/></svg
>{attachment.filename} ({formatFileSize(attachment.size)})
</a>
{/each}
</div>
{/if}
</div>
{/each}
</div>
<div class="portal-composer">
<RichTextEditor
key={`${selectedId}-${replyKey}`}
placeholder="Write a reply…"
onHtmlChange={(html) => (reply = html)}
/>
{#if $stagedUploadsList.length > 0}
<div class="portal-staged">
{#each $stagedUploadsList as upload, index (upload.file.name + '-' + index)}
<span
title={upload.error ?? upload.file.name}
class="portal-staged-chip"
class:error={upload.status === 'error'}
>
<svg
width="14"
height="14"
viewBox="0 0 24 24"
fill="none"
stroke="currentColor"
stroke-width="2"
stroke-linecap="round"
stroke-linejoin="round"
><path
d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
/></svg
><span class="portal-staged-name">{upload.file.name}</span>
{#if upload.status === 'staging'}
<span class="portal-pct">{Math.round((upload.offset / upload.file.size) * 100)}%</span>
{/if}
{#if upload.status === 'ready'}
<span class="portal-pct">{formatFileSize(upload.file.size)}</span>
{/if}
{#if upload.status === 'error'}
<span>failed</span>
{/if}
<button
type="button"
onclick={() => stagedUploads.removeFile(upload.file)}
class="portal-staged-x"
aria-label={`remove ${upload.file.name}`}
>
×
</button>
</span>
{/each}
</div>
{/if}
<div class="portal-composer-row">
<input
bind:this={fileEl}
type="file"
multiple
class="hidden"
onchange={(event) => {
stagedUploads.addFiles(Array.from((event.currentTarget as HTMLInputElement).files ?? []));
(event.currentTarget as HTMLInputElement).value = '';
}}
/>
<button type="button" onclick={() => fileEl?.click()} class="portal-attach-btn">
<svg
width="14"
height="14"
viewBox="0 0 24 24"
fill="none"
stroke="currentColor"
stroke-width="2"
stroke-linecap="round"
stroke-linejoin="round"
><path
d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
/></svg
>attach
</button>
<span class="portal-notes">internal notes stay private — you only see replies</span>
<button
onclick={() => void sendReply()}
disabled={
busy ||
stagedUploads.inFlight() ||
(!textOfHtml(reply) && stagedUploads.readyIds().length === 0)
}
class="portal-send"
>
send reply
</button>
</div>
</div>
{:else}
<div class="portal-detail-empty">
<p class="portal-empty-detail">
{tickets.length === 0
? "You don't have any requests yet."
: 'Select a request to open it.'}
</p>
<p class="portal-empty-note">You can also reply by email to your ticket address.</p>
</div>
{/if}
</section>
</main>

{#if showNew}
<div class="portal-modal-scrim">
<form class="portal-modal" onsubmit={createTicket}>
<div class="portal-modal-head">
<h3>new request</h3>
<div class="portal-modal-rule"></div>
</div>
<label class="portal-modal-field">
<span>subject</span>
<input bind:value={newSubject} placeholder="What do you need help with?" required />
</label>
<label class="portal-modal-field">
<span>description</span>
<textarea bind:value={newBody} placeholder="Tell us what happened (optional)" rows="4"></textarea>
</label>
<div class="portal-modal-actions">
<button type="button" onclick={() => (showNew = false)} class="portal-modal-cancel">
cancel
</button>
<button
type="submit"
disabled={busy || !newSubject.trim() || !clientId}
class="portal-modal-create"
>
create request
</button>
</div>
{#if !clientId}
<p class="portal-modal-noclient">
No company is linked to your account yet. Ask your MSP to link it.
</p>
{/if}
</form>
</div>
{/if}
</div>