# STATUS

Rolling build state for Kipple. **Every work session must read this first and
update it (plan table + recent sessions) before committing**, so any other
chat or contributor can pick up where work left off. Deep design lives in
`docs/PLAN.md`; conventions in `AGENTS.md`.

## Current phase

**Phase 1 — Core ticketing.** Phase 0 (foundation) is complete.
Email outbound (§5b), email inbound, the client portal with magic-link
login, time tracking v1, the SLA feature (backend + workspace UI), and
item 11 (email templates + rules, notification center, dashboard stats +
presence) are live end-to-end.
All 18 rows in the plan table are shipped — including per-client
branding for the portal (row 12), attachments v1 (row 13), hold states
(row 14 — waiting on client/vendor, hold timers, auto-close with
pre-close warning, issue #30, shipped 09-03), staff per-client access
restriction (row 15), agent invites (row 16), client self-registration
(row 17), and attachments v2 (row 18 — tus uploads + S3 adapter).
Phase 1 is complete. Phase 2 is in progress: row 1 (REST API v1 + MCP)
is live — public REST API with scoped API keys, OpenAPI 3.1 served
from the shared Zod schemas, and the real MCP server (stdio +
streamable HTTP, 7 core tools over the REST API). The Microsoft 365
outbound mail provider (Graph + SMTP-OAuth2) is on branch
`feat/m365-mail-provider` (PR in flight). Phase 2 continues with
webhooks and the integration providers.

Update composers (workspace + portal) are now a rich text editor
(TipTap): headings, lists, code, quotes, links, image embeds by URL, font
size — sanitized HTML in the web timeline, plain-text email egress.

## What's live

- **Public REST API v1 + MCP (Phase 2 row 1):** the REST API is open to
  **API keys** — `api_keys` (migration 0017) stores only the sha256 hash + a
  12-char display prefix; the full key (`kip_` + 32 random bytes base64url)
  is returned exactly once at creation. `Authorization: Bearer kip_...`
  resolves by hash lookup and proceeds **as the creating user** — all RBAC +
  client scoping apply, a key never elevates; dead/unknown/expired key = 401
  (house error shape). Scope model v1 = a small fixed scope enum over the
  staff route groups in `@kipple/shared` (tickets/clients/contacts/time,
  read+write pairs); every `/api` route maps to exactly one scope
  (`apps/api/src/api-keys.ts`) and a key outside its scopes = 403 (the
  out-of-scope=404 rule stays for contact users); unmapped routes (users,
  email, SLA, rules, instance settings, key management, portal, setup,
  `/api/me`) are unreachable by keys. `last_used_at` touched at most once per
  60s per key. Superuser key management: `POST/GET/DELETE /api/keys`
  (create = 201 + full key once, list = metadata only, delete = revoke with
  `revoked_at`; duplicate name per user 409; audit rows `api_key.create` /
  `api_key.revoke`; web panel in the system settings drawer, ex-stub). **OpenAPI
  3.1** at `GET /api/openapi.json` (no auth): bearer security scheme + the key
  routes + the clients/contacts/tickets/updates core, request/response
  wire shapes generated from the shared Zod schemas via `zod-to-json-schema`
  (3.0-style `nullable` normalized to the 3.1 `anyOf` form; a test pins
  3.1-validity). **MCP server** (`apps/mcp`, real, not the scaffold): both
  transports — stdio (default) + streamable HTTP
  (`KIPPLE_MCP_TRANSPORT=http`, stateless mode) — and 7 tools (inputs =
  shared Zod schemas, advertised JSON schemas generated from the same
  objects): `list_tickets` (filters), `get_ticket`, `create_ticket`,
  `add_update` (public/internal — internal only works with a staff key),
  `list_clients`, `create_client`, `list_contacts`. The server talks to the
  REST API over HTTP with `KIPPLE_API_URL` + `KIPPLE_API_KEY` — it
  dogfoods the API, never reaches in-process into the domain layer. 37 new
  tests (16 api e2e incl. key-scoped client-scoping, 10 shared, 9 mcp
  incl. an in-memory transport smoke, 2 openapi).
- Monorepo (pnpm + Turborepo); CI (lint/typecheck/test + dependency audit) +
  GHCR image builds on push
  (`ghcr.io/kulik-labs-development/kipple/{api,worker,mcp}`, public → anonymous pull);
   `deploy/docker-compose.yml` (BYO proxy) / `deploy/docker-compose.proxy.yml`
   (bundled Caddy) deploy via CLI or as a Portainer CE/BE stack (needs
   `AUTH_SECRET` + `PUBLIC_URL`; optional `KIPPLE_TAG`, `TRUST_PROXY`,
   `COMPOSE_PROFILES=dev`) — full guide in `docs/DEPLOYMENT.md`
- Postgres schema (Drizzle, migrations auto-run on api boot): users, sessions,
  accounts, verification, twoFactor, clients, contacts, contact_clients, tickets,
  updates, settings, email_outbox, email_messages, time_entries, sla_policies,
  email_templates, rules, rule_runs, notifications
- better-auth: email+password, TOTP 2FA plugin (UI not built yet), signups closed
  after first user; first-run setup wizard makes owner a superuser
- RBAC: `role` column + `requireUser`/`requireRole` helpers
- Theme system: token-swap themes (console, graphite, slate, blush) in
  `packages/ui/themes/`, registry in `@kipple/shared` (`THEMES`), instance theme in
  `settings` key `theme`, per-user theme/color-mode via `PATCH /api/preferences`
- Ticket domain API: `GET/POST /api/clients`, `GET/PATCH/DELETE /api/clients/:id`,
  contact CRUD + M2M client links (one primary), `GET/POST /api/tickets`
  (filters: status/priority/clientId/assignedTo/q), `GET/PATCH/DELETE /api/tickets/:id`
  (delete = soft, status `deleted`), `POST /api/tickets/:id/updates`
  (public/internal; contacts forced public)
- Ticket numbers: Postgres sequence `ticket_number`; alias
  `support+{number}@{domain}` assigned on create (domain from `settings` key
  `email`, fallback `kipple.local`)
- Client scoping in the query layer: contact users only see their contact's
  clients (404 for out-of-scope ids, never 403 — no existence leaks); enforced
  by `clientScope()` in `apps/api/src/access.ts`
- Audit log: `audit` table + `logAudit()` on every domain mutation
- `users.contact_id` links portal users to contact records; `/api/me` returns
  `contactId`
- Web: setup, login, workspace shell (Tailwind v4, semantic tokens only)
- Ticket domain API: clients, contacts (M2M `contact_clients` with one
  primary), tickets (sequential number + `support+{n}@{domain}` alias on
  create), updates (public/internal), `GET /api/users` (staff list). Audit
  log on every domain mutation. Client scoping enforced in the query layer:
  contact users only see their own clients' data; internal notes and deleted
  tickets are never returned to contacts
- Agent workspace UI: queue pane (status filters with counts, subject search
  with `/` shortcut, status LED, priority badges, relative timestamps),
  ticket detail (status/priority/assignee/tags controls, terminal-style
  update timeline, public reply / internal note composer, soft delete),
  new-ticket modal, live stats tiles, 30s polling
- Ticket alias scheme locked: plus-addressed `support+{number}@{domain}`, no
  subdomains/catch-alls (PLAN.md §5, §12 #10)
- Email outbound (§5b): pluggable provider interface (`send`/`testConnection`/
  `status`) in `packages/mail` with a generic SMTP provider (nodemailer;
  no-auth/basic-auth, STARTTLS/TLS); delivery pipeline = `email_outbox` row
  (audit log) + BullMQ `email-outbox` queue → worker delivery with retry +
  exponential backoff (5 attempts, 30s→1h cap), permanent errors (535/550/553/
  554, auth failures) fail fast; staff public updates + staff ticket creates
  with a body enqueue a client reply (From = configured sender, Reply-To =
   ticket alias, subject tagged `[KIP-{n}]`); SMTP password encrypted at rest
   (AES-256-GCM keyed from AUTH_SECRET, `enc1:` prefix); API: `GET/POST
   /api/email` (settings, masked), `POST /api/email/test-connection`,
   `GET /api/outbox` (filterable activity log), `GET /api/outbox/provider`
   (status), `POST /api/outbox/test` (one-click test send),
   `POST /api/outbox/:id/retry`. M365 provider on
   `feat/m365-mail-provider` (graph + smtp-oauth2 modes, zero-dep token
   client, clientSecret enc1: at rest, provider dispatch + masked reads);
   Google Workspace = Phase 2
 - Email inbound (§5.1): worker IMAP IDLE loop (imapflow 1.7.6,
    `mailboxOpen`/`fetchAll`/`idle`/`exists` events) with catch-up scan of
    unread (capped 100) + live `exists` pickup + reconnect backoff 5s→5min;
    parsing in `packages/mail` (mailparser,
   canonical Message-IDs) with fixture `.eml` tests; `email_messages` table
   (`message_id` unique = idempotency key); match order alias → `[KIP-n]`
   subject tag → References/In-Reply-To (inbound ∪ outbox ∪
   `updates.email_meta.messageId`) → known contact creates a ticket on the
   primary client; unknown sender logged, no ticket; inbound updates are
   public, authored by the contact's portal user, `email_meta.messageId`
   stamped; mail stays unseen (readOnly) so rescans are safe; `GET/POST
   /api/imap` + test-connection (password encrypted at rest)
 - Magic-link login + client portal (plan item 8): better-auth `magicLink`
   plugin (hashed single-use tokens, 10 min expiry, 5/10min rate limit,
   sign-up disabled) wired to our outbox via a `sendMagicLink` hook that only
   emails LOCAL CONTACT accounts (unknown emails, SSO users, and staff get
   nothing; the request response is identical either way — no enumeration);
   verify redirects to `/portal` with a signed session cookie; public
   `POST /api/auth/sign-up/email` intercepted at 403 once the instance has
   users (the block moved out of a better-auth hook so server-side
   provisioning can create users); `POST /api/contacts/:id/portal` lets staff
   provision (idempotent) a contact's portal account (random credential
   password — magic link is the only door); `/api/me` returns
   `primaryClient` for contacts; web: login view with client (magic link) /
   agent (password) tabs, new PortalView (request list with status chips +
   search, thread view, reply, new-request modal, 30s polling), role-based
   routing in App (contact → portal, staff → workspace)
 - Time tracking v1 (plan item 9): `time_entries` table (migration 0005;
  running timer = `duration_s IS NULL`, one per agent; `client_id`
  denormalized for billing reports). API: `POST /api/time/start` (409 if a
  timer is already running), `POST /api/time/stop` (min 1s),
  `POST /api/time/entries` (manual: startedAt + durationS 1s–24h),
  `GET /api/time` (filters ticketId/clientId/agentId/billable/running/
  completed/from/to; client-scoped — contacts see only their clients),
  `GET /api/time/active`, `PATCH/DELETE /api/time/:id`; audit rows on every
  action. Web: TimePanel in the ticket detail (totals + billable totals,
  start/stop with live tick, entry list with billable toggles + delete,
  manual-entry form), active-timer chip in the workspace header, `T`
  shortcut toggles the timer for the selected ticket
  - SLA feature backend (plan item 10): enable-able, OFF by default
    (`settings` key `sla`). `sla_policies` (migration 0006): named policies
    with per-priority response/resolve targets in business minutes; exactly
    one instance default. Precedence per ticket: ticket override
    (`tickets.sla_policy_id`, PATCH-able) > client policy
    (`clients.sla_policy_id`) > instance default; the resolved id is recorded
    on the ticket so due times survive policy edits/deletes. Business hours
    are an IANA timezone + per-day windows (`settings` key `business_hours`,
    default Mon–Fri 09:00–17:00 UTC); all math is minute-stepped in
    `@kipple/shared` (`addBusinessMinutes`/`businessMinutesBetween`, exact
    across DST, 12 unit tests). Due times = `sla_response_due_at` /
    `sla_resolve_due_at` computed from ticket creation (or re-creation on
    priority/policy change); states `pending | at_risk | breached | met`
    (at risk = ≥75% of the business time elapsed). Events fire once each via
    the state machine: a staff first reply (or close) settles response/
    resolve met-or-breached immediately; a BullMQ `sla` queue repeatable
    `sla-tick` job (worker, 60s) walks open tickets for at-risk/breach
    transitions. Every event writes a `system` update (visible in the
    timeline) + an audit row (`sla.response.at_risk` etc.). API:
    `GET /api/sla/config` (staff), `POST /api/sla/settings` +
    `POST /api/sla/business-hours` (superuser), `GET/POST /api/sla/policies`
    + `PATCH/DELETE /api/sla/policies/:id` (list/read staff, writes
     superuser; duplicate name = 409). SLA fields are stripped from ticket
     responses for contact users (no portal leakage). 9 new api e2e tests.
     Web display (countdowns, badges, policy manager) = next step
- Item 11 (plan item 11): **email templates** — `email_templates`
   (migration 0007); 4 defaults (ticket_new, ticket_reply, ticket_close,
   csat) seeded at first-run setup, ALL disabled — nothing auto-sends.
   `{{dotted.path}}` rendering (unknown vars → empty). API:
   `GET /api/email/templates` (staff), `POST/PATCH/DELETE`
   `/api/email/templates[/:key]` (superuser; dup key = 409),
   `POST /api/email/templates/preview` (staff — render against a real
   ticket). **Rules engine** — `rules` + `rule_runs` (every execution
   logged). Match: event (ticket.created / ticket.status_changed /
   ticket.reply / ticket.updated) + status/fromStatus/priority/clientId/
   tags (all must match)/staffOnly. Action (one per rule):
   send_template (rendered → outbox via the provider queue) | assign |
   add_tag | set_status (close also settles SLA) | webhook (HMAC-SHA256
   `x-kipple-signature` when a secret is set, 10s timeout). Disabled until
   enabled. Events fire from the ticket routes after the main writes;
   create/patch responses re-read the row so rule mutations are visible.
   `POST /api/rules/test` = dry-run "what would fire" preview (never
   executes). `GET /api/rules/runs` = execution log. **Notification
   center** — `notifications`; fan-out to the ticket's assignee (never the
   actor): assigned (create/reassignment), staff reply, status change, and
   SLA breach (via `emitSlaEvent`). API: `GET /api/notifications[?unread]`,
   `GET /api/notifications/count`, `POST /api/notifications/read`
   (self-scoped). **Presence** — `PATCH /api/me/presence`
   (online/away/busy/offline, self-only; column pre-existed). **Web** —
   `NotificationBell` (30s poll, unread badge, dropdown, mark-all-read,
   click-through marks the item read and opens the ticket),
   `AutomationManager` (superuser modal, two tabs): templates tab
   (list/enable/edit with `{{var}}` hints, rendered preview against the
   selected ticket, create/delete) and rules tab (list with match/action
   summaries + on/off, editor for event/conditions/action, "test — what
   would fire" dry-run panel driven by `POST /api/rules/test`); header
   presence picker; dashboard stats gain an **overdue** tile (active
   tickets on a breached SLA line, danger colored) + a 14-day
   opened/closed bar strip (`dailySeries` + `Sparkline`). 10 new api e2e
   tests + 2 new web unit tests.
- Per-client branding (plan item 12): `clients.branding` (jsonb, column
  has existed since migration 0000) is now `{ themeId?, accent?, logoUrl? }`
  validated by `ClientBranding` in `@kipple/shared` (themeId must be a
  portal-surface theme from the THEMES registry, accent = hex color,
  logoUrl = URL). `POST/PATCH /api/clients` accept it (`{}`/`null` store
  as null; duplicate rules unchanged); `GET /api/me` returns the contact's
  OWN primary client's branding (never another client's — scoping test
  included). Web: portal theme precedence = user preference > client
  branding.themeId > instance theme; branding.accent overrides the
  `--color-accent` token for the portal only (staff workspace untouched);
  PortalView renders the client logo in the header (+ browser favicon and
  document title) with a broken-image fallback. `ClientManager` workspace
  modal (superuser/admin, "clients" header button): client list + create,
  branding editor (theme picker limited to portal themes, accent with
  color picker, logo URL with live preview), save/clear. 9 new api e2e
  tests + 5 new web unit tests.
- Attachments on updates (plan item 13, v1): `attachments` table
  (migration 0008, cascade-deletes with the update) + local-disk storage
  under `STORAGE_DIR` (default `/app/storage` in the api image, backed by
  the `storage-data` named volume in both compose files; per-file cap
  `ATTACHMENT_MAX_MB`, default 25MB). Uploads = `POST
  /api/tickets/:id/updates` in multipart mode (fields kind/body + 1–10
  files; JSON body-only mode unchanged; overflow = 413 `file_too_large`
  with partial files cleaned up); download `GET /api/attachments/:id`
  (session cookie; contacts only see public updates on their own
  clients' tickets — out-of-scope and internal files 404, no existence
  leaks; `content-disposition: attachment` with UTF-8 filename* +
  nosniff); staff-only `DELETE /api/attachments/:id` (row + file, audit
  row). Disk path = server-generated id under a 2-char shard — the client
  filename is display data only (traversal-safe by construction). Ticket
  detail returns `attachments[]` on each update; workspace + portal
  composers gain a file picker (chips with size, remove, send-with-or-
  without text) and both timelines render attachment chips. 11 new api
  e2e tests + 4 web unit tests. Follow-ups (backlog row 18): chunked/tus
  uploads, S3 adapter, editable MIME allowlist, superuser upload
  settings.
- Rich text editor for ticket updates (post-Phase-1 follow-up, 09-01): TipTap v3
  editor in the workspace + portal update composers (replaces the plain
  textarea). Toolbar: bold/italic/strikethrough/underline/inline code, h1-h3 +
  paragraph, font-size marks (fs-sm/base/lg/xl utility classes — rendered via CSS,
  never inline styles, so the sanitizer stays closed), bullet/numbered lists,
  blockquote, code block, links (autolink, `target=_blank`), image embeds by URL
  (v1 — inline file upload = follow-up; attachments stay on the chips), horizontal
  rule, clear formatting, undo/redo. Bodies store sanitized-friendly HTML; every
  render (workspace timeline + portal thread) runs `toRenderable()` — legacy plain
  text is escaped + line-broken, HTML is DOMPurify-sanitized (tag/attr allowlist,
  URI-scheme allowlist + attribute hook stripping data:/javascript:). Email egress
  strips HTML at the `enqueueOutbox` seam (shared `htmlToText`: blocks to newlines,
  tight lists kept tight, entities decoded) so the plain-text transport never
  carries tags. New files: `packages/shared/src/rich.ts` (+ `./rich` subpath export
  — keeps node-only shared code out of the web bundle), `apps/web/src/lib/rich.ts`,
  `apps/web/src/lib/fontSize.ts`, `apps/web/src/components/RichTextEditor.tsx`,
  rich-text CSS in `apps/web/src/index.css` (semantic tokens only). Tests: shared
  rich 6, web rich 8 (XSS cases, legacy pass-through, emptiness checks); gates
  4/4 tasks green.

## Phase 1 — active plan

| # | Item | Status |
|---|------|--------|
| 1 | Ticket domain API: clients, contacts (M2M with primary client), tickets (number + alias), updates (public/internal) | done |
| 2 | Client scoping in query layer + mandatory client-scoping tests (contact users only ever see their own client's data) | done |
| 3 | Audit log on all mutations | done |
| 4 | `users.contact_id` link so portal users map to contact records | done |
| 5 | Email outbound: provider queue (§5b) — generic SMTP first, then M365 OAuth2 (adoption gate) | done (SMTP; M365 on `feat/m365-mail-provider`; Google = Phase 2) |
| 6 | Email inbound: worker IMAP IDLE (imapflow) + mailparser, Message-ID dedupe, thread matching (References → alias → subject tag → contact), no match → new ticket | done |
| 7 | Agent workspace UI: queue, ticket detail with update timeline, reply, status/priority/assign/tags | done (SLA timers arrive with item 10) |
| 8 | Client portal + magic-link login for contacts (portal users hard-scoped to their clients) | done |
| 9 | Time tracking v1 (billable/non-billable per ticket/agent/client) | done |
| 10 | SLA feature (enable-able, OFF by default; per-client/per-ticket policy precedence) | done |
| 11 | Email templates + rules v1 (nothing auto-sends by default), notification center, dashboard stats + presence | done |
| 12 | Per-client branding override for portal theme (uses `clients.branding`) | done |
| 13 | Attachments on updates v1 (multipart uploads, local disk, client-scoped) | done (v1 — chunked/S3 = row 18) |
| 14 | Hold states "waiting on client/vendor" + hold timers, auto-close with pre-close warning (template + rule) | done (09-03, issue #30) |
| 15 | Staff per-client access restriction (query-layer scoping, unrestricted by default) | done |
| 16 | Agent signups: admin-invited via email token link, MFA on first login | done |
| 17 | Optional client self-registration, gated by per-client allowed email domains (off by default) | done |
| 18 | Attachments v2: chunked (tus) uploads + S3 adapter + editable MIME allowlist + superuser upload settings (PLAN §6b) | done |

## Recent sessions
- **2026-12-07 (generic time tracking — no-ticket entries + everyone's hours in one list)** — the 28px rail gains a third icon (a clock, staff-visible) that opens the drawer on a new `time` tab: a generic section for hours with no ticket. Start/stop a no-ticket timer with the client picked up front (no client = internal), a manual entry form (date, minutes, client, note, billable), and one scope-filtered list of everyone's hours with agent/client/billable filters (`?noTicket=true` = the no-ticket set) and inline billable-toggle/delete. Schema: `time_entries.ticket_id` + `client_id` are now nullable (migration 0020); ticket entries still denormalize the client from the ticket at entry time. API: start/entries accept optional `ticketId` + `clientId` (a no-ticket entry with a client outside the caller scope = 404), scoped staff's list is now their clients OR their own entries, and scoped staff manage their own internal entries while all-scope staff manage everything. One running timer per agent (ticket or not) — the topbar chip shows it, and the `T` shortcut stops a running no-ticket timer (a ticket timer only when it is the open ticket). The ticket detail's TimePanel is untouched. Two new tests (no-ticket round-trip + scoped-staff isolation). Gate green (54 files / 501 tests), build clean.
- **2026-12-06 (queue moved to a sidebar tab — the double-sidebar is gone)** — the 28px rail is staff-wide (list icon for all staff, gear icon superuser-only) and IS the tab switcher: each icon opens the 340px drawer on its tab, and clicking the active tab's icon closes the drawer; the drawer head is now the title of the current tab (the QUEUES/SETTINGS tab row is gone), and both rail icons were redrawn to a matching visual weight (vertical strokes) and stacked vertically (the rail's flex had no direction, so the second icon sat beside the first). The queue card list stays in the main area (new shared QueueList — / renders it as the full main content and /tickets/[id] renders it under the ticket), and the ticket detail is the right pop-over again, sliding over the cards (detail-panel back to absolute, 58% width); the drawer's queues tab holds the selection rail only (status/client/mine rows, URL-driven). The queue load moved to the root layout (staff-only — contacts get an empty queue, the SLA flag comes from the client config). Behavior: the drawer opens by default on the queues tab; a hard refresh on /settings/* opens it on the settings tab; closing the drawer keeps the current route (on a ticket the detail stays); the close control is a double-left chevron left of the tab title (tooltip "collapse"). Same session: ticket thread updates in realtime — any thread-affecting write (inbound email processed, a ticket created with an initial reply, an update posted, or a ticket patched) fans out a `ticket` frame over the existing `/v1/events` SSE stream (the presence stream is unchanged), and the staff layout holds one EventSource that invalidates all data on any `ticket` frame — the open ticket thread and the queue cards re-fetch with no refresh (the 30s poll's invalidation, pushed instead of polled; any ticket frame refreshes the current view). Gate green (54 files / 499 tests), build clean.
- **2026-12-06 (main push — the port shipped to main, PRs closed)** — shipped direct to main per the 2026-12-05 order: fast-forward from main's b665f36 (main's 415 proxy-content-type fix was already merged into the port — the four legacy `apps/api` files of that fix stay deleted; the pin lives on in `src/lib/compat/http.ts` + `src/lib/compat/http.test.ts` and the SSR runtime finding), PRs #160 + #161 closed as superseded. Security pass 2c (adversarial, SEC_ARGUMENTS.md, agreed-sane after round 2): 10 findings, 0 spec-breaks. Fixed in code at c1a0a8a: S-2 (protocol-relative `//` URIs passed the sanitizer allowlist — the regex now rejects them, strictly stricter than legacy) and S-3 (HTML comments survived the sanitizer — a post-walk comment strip, DOMPurify-parity); both live-probed in the browser (payload href stripped, injected comment gone). S-10: the kit-3 adapter-node body ceiling is the `BODY_SIZE_LIMIT` env only (default 512K — missed by the static audit, which called it 200kb; a 512K ceiling silently 413s any multipart over 512KB, below the 5MB TUS chunk size), and the compat errorResponse masked the framework 413 as an opaque 500 — `BODY_SIZE_LIMIT=512M` is now set in both compose files + `.env.example` + DEPLOYMENT.md's env table, and errorResponse surfaces status-carrying framework errors (413 → `payload_too_large`; 2 unit tests). Documented, no code: S-1 (outbound webhook / rule-webhook SSRF — byte-parity with legacy, superuser-gated; a host blocklist would break legit self-hosted internal targets) as a known limitation in DEPLOYMENT.md, the harden-now-vs-follow-up call left open. S-4: the spec's "5MB" was a description mismatch — the server-side cap is the 25MB `ATTACHMENT_MAX_MB` default (1–4096 configurable); 5MB is the client TUS chunk size; spec text corrected, the 25MB cap live-verified (30MB → 413 `file_too_large`). S-5..S-9 accepted as byte-parity with legacy (inbound URL-path secret ceiling, no app-level CSRF with the TRUST_PROXY caveat, unbounded SSE, the /setup first-run race, the TUS concurrent-append race). Gate green on the pushed tree (54 files / 499 tests), build EXIT=0.
- **2026-12-06 (dep hardening + sveltekit 3 + strict build)** — security bumps: `better-auth` + `@better-auth/drizzle-adapter` 1.7.29 (2 critical advisories), `nodemailer` 10.1.4, `vitest` 4.1.12; transitive overrides (cookie 0.7, cross-spawn 7.1.1, minimatch, source-map-js, ip-address, esbuild, qs). Lockfile regenerated: 8 legacy monorepo importer blocks (`apps/*`, `packages/*`) that no longer exist on disk were pruned — 47 ghost-only advisories cleared. Zod 3 → 4 (12 schema sites, e.g. `z.string().email()` → `z.email()`); the OpenAPI wire shapes are now hand-written (`zod-to-json-schema` removed — it silently returns `{}` for v4 objects despite a peer claim). Runtime fix: `account.issuer` nullable (migration 0019) — better-auth >=1.7.3 no longer writes the column and its drizzle adapter rejects a required column it never writes at schema-validation time, which threw on every `getSession` (systemic 500s). Gate green (54 files / 497 tests). Same session: SvelteKit 3 + Vite 8 + TypeScript 6 (adapter-node 6): `svelte.config.js` retired in favor of the `sveltekit()` Vite plugin, `csrf` restored as a trustedOrigins special value, the removed `$lib` virtual module replaced by a `#lib` package-imports alias (164 import sites renamed), and `cookie` left on kit 3's own 2.x range — the kit-2-era 0.7 override forced the old parse API across the graph and 500'd every request of the built app while the test gate stayed green, caught by the visual stack. Build hardening: `pnpm build` now runs a strict wrapper that fails on any compiler warning (the parity a11y classes are justified at the source via `warningFilter` + per-site `svelte-ignore` comments, so a warning reaching the wrapper is a regression); the CI check job runs the build, and the audit job fails hard at `--audit-level low` (no cron — manual runs only). Gate green again (54 files / 497 tests).
- **2026-12-06 (UI parity complete — every known-gap surface is 1:1 with the legacy React app)** — the 11 known-gap feature-class items closed on the port, each verified against the legacy bytes (b665f36): slide-over ticket detail + selected-card accent (F-07/F-17), staff controls row + SLA chips/policy + timer chip and TimePanel (F-09/F-10/F-15), TipTap rich composer + rich body rendering + attachments (F-14/F-11/F-13), superuser settings rail + 10-section settings drawer + profile menu item (R-02), branded two-pane login + contact portal + first-run setup view (R-04/R-05), 30s polling for queue/detail/bell/active timer (R-03); gate green at every chunk (54 files / 497 tests).
- **2026-12-05 (merged main's 415 fix into the port — 947a1ab)** — merged origin/main (the 415 proxy-content-type fix, 947a1ab) into the port: the 4 legacy `apps/api` files stay deleted (the 415 pin lives in `src/lib/compat/http.ts` + `src/lib/compat/http.test.ts`), `docs/STATUS.md` auto-merged. AGENTS/PLAN/README refreshed for the single-app reality (no monorepo/worker/Redis claims, the 5 lost path refs restored, dev/compose commands corrected). Gate green on the final tree (54 files / 497 tests).
- **2026-12-05 (UI parity verify pass — adversarial design-parity audit of the frame port)** — 35 findings (18 SPEC-BREAK / 5 RISK / 12 FLAG) audited, every one verified against the legacy tree (b665f36)
  - fixed: square frame (the 4px radius token left unused), static "kipple" wordmark, topbar geometry + 2px rule + parity chrome, side nav removed, ticket detail head/meta/update cards + bracketed stamp format, queue rail metrics + card left bar + last-card rule, SLA field label/values, status bar separators/tracking, bell/modal/menu metrics, body font size
  - round 4 (G-08/G-13): new-ticket modal metrics + bell item head — modal 512px / 16px gap, 12px title + labels (0.1em tracking), 14px fields, create button px-3 py-1, bell item head 12px/0.1em; pinned from the legacy bytes after the first lead's px-4 py-3 turned out to be a mis-transcription of the audit's own 12×4 (the .ghost cancel already matched legacy px-3 py-1 — no change)
  - rebutted (ARGUMENTS.md, REBUTTALS): plain-text composer is parity in this frame (F-11) · selected-card state owed by the slide-over (F-17) · bell glyph, no icon library (G-04) · color mode moved into the user menu (F-05) · login out of frame (R-04)
  - feature-class gaps left as-is (out of frame): slide-over detail (F-07) · staff edit row (F-09) · SLA chips (F-10) · attachments (F-13) · rich composer (F-14) · timer surfaces (F-15) · settings drawer (R-02) · 30s polling (R-03) · contact portal (R-05)
  - gate: 54 files / 497 tests green
- **2026-12-05 (frame port — the legacy staff UI frame on the SvelteKit shell, folded into PR #161)** —
  The M2 shell now carries the frame the re-architecture dropped. **Topbar:**
  wordmark + WORKSPACE label, the underline search (the `/` shortcut focuses
  it; the filter narrows subject within the rail selection, client-side —
  legacy behavior), the notification bell (30s poll of `GET /v1/notifications`
  + `/count`, unread badge + one-shot wiggle on arrival, mark-all-read,
  click-through marks the item read and opens the ticket), + NEW TICKET
  (modal: client / priority / subject / tags / message → `POST /v1/tickets`,
  then invalidate + jump to the created ticket), the color-mode toggle
  (unchanged), and the user avatar chip (uploaded image via
  `GET /v1/me/avatar`, degrading to initials) with the legacy profile menu
  (theme — 'default' = company setting + the agent-surface themes →
  `PATCH /v1/preferences` + reload; self-service presence →
  `PATCH /v1/me/presence`, kept live by the SSE presence frames; sign out).
  **Queue home = the legacy queue pane:** a 220px filter rail (STATUS group
  + assigned-to-me + CLIENTS group) with LIVE counts derived from the full
  scope-filtered list (the /v1 surface has no count endpoint — legacy
  behavior; the API list is capped at its own 200-row limit), ticket cards
  (LED / status / number / subject / updated age, client row, the
  assignee / priority / SLA / opened strip), a head with the visible-set
  count + overdue badge (active tickets on a breached SLA line) and the
  legacy sort cycle (last replied recent/oldest, opened oldest). The rail
  selection is URL-driven (`?status=` / `?client=` / `?mine=1`) so deep
  links survive refresh. **Bottom status bar** (legacy footer): GitHub
  project link + version, the live presence readout, the instance name,
  the signed-in user's email. Data comes only from existing /v1 endpoints:
  the ticket-list filters (`status` / `priority` / `clientId` / `assignedTo`
  / `q`, AND-combined server-side) are the query surface the frame issues,
  plus clients / users / notifications / SLA config / presence. Contacts
  skip the staff-only extras at load (staff names + the SLA flag; those
  endpoints are staff-only by design). **Skipped (flagged):** the active-
  timer chip + `T` shortcut (time tracking is outside the frame list), the
  superuser settings drawer / system panels (not in the frame list), and
  SLA countdowns in the queue (the card shows the state line only). Tests:
  a `queue.ts` unit suite (counts, rail filtering, sort, SLA state, overdue,
  display helpers), the api-client frame-surface suite (fake fetcher + real
  `Response` objects), and a new client-scoping e2e pinning the exact
  queries the frame issues (staff AND-filters, a contact's `clientId`/`q`
  scoping, deleted exclusion even under an explicit status filter,
  `assignedTo` narrowing, staff-only reference endpoints 403 for
  contacts). Gate green (lint+typecheck+test+build, full log read).

- **2026-12-04 (adversarial review round 1 — PR #161)** — six findings
  verified against the live built app; four fixed: the compat dispatcher now
  runs the body read inside its error guard (malformed JSON / unsupported
  content-type return the house 400/415 JSON instead of a 500 fallback), the
  response translator passes native Response payloads through (the
  `GET /v1/events` SSE stream is no longer dropped), the cross-origin form
  guard is off (legacy parity; plain-HTTP self-hosted deploys), and the
  DEPLOYMENT.md inbound webhook URLs point at /v1/... . One documented
  deviation: request bodies without a Content-Type header are discarded by
  the SvelteKit node adapter (clients must set one — see DEPLOYMENT.md); text/plain bodies to JSON routes are now rejected with 415 rather than reaching handler validation (same note).
  Two cosmetic runes build warnings left as-is.


- **2026-12-03 (single-app cutover — ONE top-level SvelteKit app is the whole product)** —
  Branch `port-sveltekit-one`. The whole product is now the one SvelteKit app at the
  repo top level: `svelte.config.js` + `package.json` at root, code under `src/`, UI
  routes at the root (`/login`, `/`, `/tickets/[id]`), the full API surface as
  per-endpoint server routes under `src/routes/v1/**` (the M1 catch-all + route table
  is being replaced; until it is, the compat reader + inject harness + gate are
  unchanged), better-auth at `/v1/auth`, `/healthz` unchanged. `packages/shared`,
  `packages/mail`, `packages/ui` are folded into `src/lib/` (shared/ mail/ ui/ + the
  old app src), the legacy apps (`api`, `web`, `worker`, `app`, and `mcp` — CUT for
  the MVP, revisit after the bones are up) deleted from the tree, pnpm-workspace +
  turbo flattened away (root is now the single package). The worker is gone too: the
  in-process background (`src/lib/jobs.ts`, started from hooks.server.ts under
  `!building`) runs the ~60s scheduler (sla tick, hold tick, due email-outbox rows,
  due webhook deliveries) and the IMAP ear (catch-up scan + live exists pickup
  feeding `processInboundMessage` directly; mail stays unread until the core acks,
  message_id unique = idempotency). BullMQ/Redis are out of the app entirely — retry
  state lives in the DB (`attempts`/`next_try_at`), the outbox/delivery rows ARE the
  queues. The API route wave migration (catch-all → per-endpoint server routes)
  has LANDED on this branch: the M1 catch-all `src/routes/v1/[...api]/+server.ts`
  is gone, and every endpoint is a real SvelteKit server route under
  `src/routes/v1/**` (77 route dirs for 114 entries, one thin
  `handlerFor(pattern)` in `src/lib/endpoints.ts` dispatching through the same
  unified table the inject harness drives, so the compat contract — the 415 pin,
  the house empty-JSON-body 400, the KippleError mapping — keeps one owner;
  `entryFor` in `compat/http.ts` is the exact method+pattern lookup and the
  now-unused `mountEndpoint` helper is deleted). The census is **114:114** with
  the old /api ({GET:40, POST:46, PATCH:12, DELETE:15, OPTIONS:1}): the guide's
  113/39-GET figure had missed the vendor inbound-webhook POST the old app
  registered in an encapsulated scope — the census tool sees it, so 114 is the
  authoritative parity. Unknown /v1 paths now 404 in SvelteKit's default shape
  (the catch-all's house JSON 404 is gone); `/v1/auth` + `/healthz` unchanged.
  Full gate green at every push (lint+typecheck+test+build, full log read).


- **2026-12-03 (SvelteKit port — MILESTONE 2: UI shell + auth + the ticket workflow)** —
  Same branch `port-sveltekit-m1`. The app gains its first UI: `/login`
  (better-auth email sign-in at `/v1/auth`), `/` (ticket list — SSR-fetched
  through `/v1/tickets` with status filters, scoped by the API), and
  `/tickets/[id]` (detail — thread rendered from `/v1/tickets/:id`, reply
  composer posting to `/v1/tickets/:id/updates` then invalidating the page).
  One shared client (`src/lib/api-client.ts`) is used by both the SSR loads
  (with `event.fetch`, which carries the incoming cookies) and browser code —
  the dogfood rule: no special UI endpoint. The root layout pulls the session
  + instance branding off `/v1/me` (the pure-SSR carve-out) and renders the
  staff shell. Styling = Tailwind 4 (the `@tailwindcss/vite` plugin, same
  version as the old web app) + the existing `@kipple/ui` theme CSS (the five
  agent/portal themes, `data-theme`/`data-mode` on `<html>`, the user's
  preference from `/v1/me`, fallback = stored choice, else console/dark).
  The per-deployment wordmark rule: CAPITALIZED letters of the instance name
  carry the accent color (kLabsDev → the L and D). Real-time: the `/events`
  SSE stream is wired in the shell for presence parity (hello/presence frames,
  a connected/reconnecting indicator); fanning the worker's event stream into
  browsers is M3, as are the MFA setup screen, rich-text reply editing, and
  attachments in the UI (the API paths exist). Gate green
  (lint+typecheck+test, full log read) + adapter-node build.
  Queue beat (same branch): **light mode** - a color-mode toggle in the
  topbar (light/dark/system) over the existing theme token system (the
  light palettes already exist in the five @kipple/ui themes): the choice
  applies immediately (device storage), 'system' tracks the OS scheme
  live (matchMedia change listener, old-web parity), and the preference
  PATCHes `/v1/preferences` best-effort (the device choice never waits on
  the network). New savePreferences on the shared client (one test). Gate
  green (lint+typecheck+test, full log read) + adapter-node build.
  Same session: **prettier adoption** - the repo's .prettierrc replaced
  with the house config (tabs, single quotes, no trailing commas, width
  100, svelte + import-sort plugins: svelte imports, svelte, $lib,
  other), a format pass over the SvelteKit app (the old web/api/worker
  stay unformatted - the M3 cutover surface, confirmed with Alex); the
  config sets no semi key so prettier's default (semicolons on) applies.

- **2026-12-03 (SvelteKit port — MILESTONE 1: pure-SvelteKit REST API surface at /v1)** —
  Branch `port-sveltekit-m1` (off main `f99ac6c`). New SvelteKit app at
  `apps/app` (`@kipple/app`, adapter-node, one Node process) hosts the whole
  versioned API. Every route in `apps/api/src/routes/*` is ported 1:1 to
  server routes under `/v1/...` — the route census is **113 endpoints**
  (39 GET, 46 POST, 12 PATCH, 15 DELETE, 1 OPTIONS; verified 1:1 against the
  old surface after de-versioning, including the NMS vendor raw-body route
  that was registered in an encapsulated context) — plus better-auth at
  `/v1/auth/*` (same `AUTH_SECRET` contract, same session semantics) and
  `/healthz`. Implementation: the route table (`src/registerApiRoutes.ts` +
  `src/routes/*`) is the verbatim port of the old fastify registrations and a
  single catch-all `src/routes/v1/[...api]/+server.ts` dispatches it; the
  compat layer (`src/compat/http.ts`) recreates fastify's content-type
  pipeline — JSON / empty / multipart (with busboy's basename
  filename-stripping) / tus raw streams / the NMS string parser, plus the two
  house body errors (bad JSON = 400, unknown type = 415). **The 415
  regression contract is preserved and pinned** by a new e2e
  (`no-415.test.ts`): a body-less, no-content-type `POST /v1/time/stop` with
  a valid session gets the handler's real answer (200/409), never a 415. The
  auth gates (MFA-on-first-login + bearer API key with scopes) carry over to
  `hooks.server.ts` on every `/v1/*` request; the request-time boot seam runs
  Drizzle migrations and constructs better-auth on the first `/healthz`|`/v1`
  request. Real-time: the `/v1/events` SSE endpoint shape is pinned (hello
  frame, 25s heartbeat, registry fan-out); the BullMQ/Redis worker-event
  bridge is `TODO(M2)`. Parity suite: all 34 `apps/api` test files ported and
  green against the new stack via a fastify-`inject` stand-in
  (`src/compat/inject.ts`, driven through the same gates) — assertions
  intact. Build: `vite build` + adapter-node, `$lib` → `src` (`files.lib`),
  zod bundled per import-site resolution (better-auth needs zod 4, the app
  uses zod 3), a lazy better-auth instance (the build evaluates route modules
  without env), and the app's own `drizzle/` folder (self-contained — the app
  must not depend on `apps/api`, which is removed at the M3 cutover). fastify
  is absent from the app's dependency tree. Gate green (lint+typecheck+test,
  full log read). Left for later: M2 = UI shell + auth + one full ticket
  workflow + live SSE payload parity; M3 = cutover (compose/deploy) + React
  app and fastify removed from the repo.

- **2026-12-03 (timer-stop 415 — proxy-added content type, catch-all parser)** —
  Time-tracking stop (and any body-less POST) was rejected with 415
  `FST_ERR_CTP_INVALID_MEDIA_TYPE` before auth on deployed instances since
  ~09-01. Root cause (source + socket-verified): the reverse-proxy edge
  (Cloudflare) adds `Content-Type: application/octet-stream` to body-less
  POSTs; fastify 5.12.5 then runs the content-type parser for that media
  type, finds none registered, and 415s. No content type at all + an empty
  body = parse skipped, which is why the inject-based suite never caught it.
  Fix: a `'*'` catch-all content-type parser (parseAs buffer) registered
  first in `buildApp()` — unregistered/proxy-added content types parse to a
  buffer (harmless for no-body routes; specific parsers for json/text-plain/
  multipart match first and are untouched), and the existing
  `FST_ERR_CTP_INVALID_MEDIA_TYPE` → 415 error mapping stays so route-scoped
  parsers keep the same client-visible status. One consequence: the tus
  chunk PATCH's wrong-content-type 415 was previously a side effect of the
  CTP (no parser for the wrong media type) — with the catch-all it is now
  the route's own check, moved above the state checks so a completed upload
  still answers 415 to a wrong content type (the `uploads.test.ts` tus
  surface pins it). Regression e2e in
  `time.test.ts` posts the exact wire shape (octet-stream + CL 0) and asserts
  200-then-409 — red without the parser (415), green with it. The same
  pass makes `users-role.test.ts`'s audit-row reads deterministic
  (`orderBy` on `createdAt`) — the positional asserts had no ORDER BY and
  flaked under the parallel-suite wipe interference.

- **2026-10-05 (dep audit — CI `audit` job green again, new 2026-09 advisory batch)** —
  `pnpm audit` clean. Lockfile-only re-resolution for the transitives:
  undici 8.10.1→8.11.2 (jsdom), fast-uri 3.1.6→3.1.8 + 4.1.3→4.2.1 (ajv /
  @fastify), hono 4.13.5→4.13.13 (MCP SDK), ip-address 10.7.0→10.7.3
  (express-rate-limit), brace-expansion 1.1.18→1.1.21 + 5.0.9→5.0.12
  (minimatch). Direct bumps inside existing ranges: fastify 5.12.1→5.12.5,
  dompurify 3.4.14→3.4.16. One override change: nodemailer ^9.1.1→^10.0.9
  (no 9.x patch exists for the new addressparser/DNS-cache advisories; v10 is
  the TypeScript rewrite whose only breaking change is a Node 20 floor — the
  repo runs node 22) + the matching `Transporter` type import in the SMTP
  provider. Full gate green (366 tests).

- **2026-10-04 (Microsoft 365 outbound mail provider — Graph + SMTP-OAuth2, settings panel)** —
  Branch `feat/m365-mail-provider` (off main `9646ca9`, PR in flight at the
  time of writing). Phase 2, row 1 of the plan (PLAN §5b continuation):
  Microsoft 365 as a second outbound provider, both delivery modes. Shared:
  `M365EmailConfig` (tenant/client Entra GUIDs, clientSecret, senderAddress,
  mode `graph|smtp` default graph) added to `EmailSettings` —
  `provider: 'smtp' | 'm365'` defaulting to smtp, fully back-compatible
  (legacy rows read as smtp, tested); `StoredM365EmailConfig` (clientSecret at
  rest) and a new `outboundSender(settings)` helper — the single "active
  provider" rule now used by delivery, magic links, invites, and the outbox
  probes. Mail: `packages/mail/src/providers/m365.ts` — zero-dependency
  client-credentials token client (node:fetch; token cache with 60s refresh
  margin + in-flight dedupe; token URL
  `login.microsoftonline.com/{tenant}/oauth2/v2.0/token`, scope =
  `{resource}/.default` — flagged: the client-credentials contract scope, not
  offline_access). Graph mode POSTs `/users/{sender}/sendMail` with an
  in-house-built MIME (headers, RFC2047 B-encoding for non-ASCII, CRLF);
  SMTP mode = Exchange Online `smtp-mail.outlook.com:587` over nodemailer
  OAuth2 (single-use transport per send, bearer via `provisionCallback` — the
  token never enters the transport options). Error mapping: graph 401→535 /
  403+404→550 / 429+5xx retryable; token 4xx→535 permanent / 5xx retryable.
  testConnection: graph = token + sender probe (403 = ok-with-note, because a
  Mail.Send-only app cannot read `/users/{sender}`), smtp = XOAUTH2
  handshake. API: the client secret rides the same enc1: AES-256-GCM seam as
  the SMTP password (masked on GET as `hasSecret`), provider dispatch, and
  `email_outbox.provider` (defaults 'smtp'). Keep-credential semantics
  (decide-and-flag): a blank password/client secret on re-save KEEPS the
  stored credential when the identity is unchanged (smtp: same username;
  m365: same client + tenant) — the panel can only read masked flags, so a
  save-after-provider-toggle must not wipe; a different identity clears it.
  `POST /api/email` now describes the persisted row (not the input) so the
  returned flags reflect the resolved secret. Web: MailManager panel (System
  → mail, previously an honest stub) — provider toggle, full SMTP + M365
  forms, per-mode Entra helper text (Mail.Send application permission + admin
  consent; SMTP mode adds Exchange Online `SMTP.SendAsApp` +
  `SmtpAuthAcceptanceOAuth2` on the mailbox), test connection, test send
  through the saved-config outbox; secrets start blank with a "leave blank to
  keep the stored value" hint; every string in the typed i18n catalog. Docs:
  DEPLOYMENT.md recipe (app registration, both permission sets, where the ids
  live, sender = the mailbox UPN) + STATUS/README/AGENTS updates. Scope
  decisions (flagged): the PLAN setup-WIZARD step is deferred — v1 is panel
  helper text + DEPLOYMENT.md; inbound stays IMAP; zero new dependencies.
  Tests: shared 12 (settings shape + back-compat + outboundSender), mail 21
  (token client, graph send, live XOAUTH2 handshake against a local
  smtp-server, error mapping, B-encoding, testConnection), api 8 e2e
  (back-compat read, enc1: at rest, masked reads, GUID validation,
  test-connection dispatch, rejected secret, test send → delivered, no-secret
  = unconfigured, keep-on-blank-re-save), web 49 (lib suite — the panel is
  presentational; the house has no render tests). Full gate green, full log
  read: lint clean, typecheck 7/7, tests shared 54 / mail 51 / api 250 /
  web 49 / ui 3, build 4/4.

- **2026-10-03 (Phase 2 row 1 — REST API v1 + MCP server, branch `feat/rest-api-v1-mcp`)** —
  The public API is now key-authenticated and documented. (K1) `api_keys`
  table (hand-rolled migration `0017_api_keys`, journal `when` strictly above
  the 0016 watermark — the migrator skips entries at or below it): id, name,
  key_hash (sha256 hex, unique), key_prefix (first 12 chars after `kip_`),
  scopes text[], user_id (creator, NOT NULL, cascade), created_at, expires_at,
  last_used_at, revoked_at; unique (user_id, name) = duplicate name per user
  409. (K2) Bearer auth parallel to the cookie session path (untouched):
  a `preHandler` hook in `app.ts` resolves `Authorization: Bearer kip_...`
  by hash lookup → active check (revoked/expired = 401 house shape) →
  `requireUser` returns a key-auth session shim, so the request proceeds AS
  THE CREATING USER with all existing RBAC + client scoping (a key never
  elevates — tested with an agent key 403'ing on an admin-only route). Scope
  model v1: a fixed 8-scope enum over the staff route groups in
  `@kipple/shared` (`apiKeys.ts`); a curated route→scope table
  (`apps/api/src/api-keys.ts`) maps every `/api` route to exactly one scope —
  key outside its scopes = 403 (NOT 404: that rule is for contact users),
  unmapped routes unreachable by keys; `last_used_at` throttled to one write
  per 60s per key (documented). (K3) Superuser key management
  (`POST/GET/DELETE /api/keys`): the full key is returned exactly once in the
  201 (never stored, never in logs/fixtures/list/audit), DELETE revokes
  (`revoked_at`, 409 if already), audit rows `api_key.create` /
  `api_key.revoke`. (K4) OpenAPI 3.1 at `GET /api/openapi.json` (unauthenticated
  — it documents the API): dep pick = `zod-to-json-schema` (the maintained
  zod→JSON-Schema bridge; the asteasolutions fork requires a zod 4 upgrade
  this repo isn't doing) — wire shapes generated from the shared Zod schemas,
  paths curated (key routes + clients/contacts/tickets/updates core), bearer
  security scheme; the lib's `openApi3` target emits 3.0-style `nullable`, so
  a small normalizer rewrites to the 3.1 `anyOf` form and a test pins it.
  (K5) MCP server: the 54-line scaffold is replaced. Both transports (stdio
  default; streamable HTTP via `KIPPLE_MCP_TRANSPORT=http` + port/path env,
  stateless mode — fresh server per request, no state to persist). 7 tools
  (list_tickets w/ filters, get_ticket, create_ticket, add_update,
  list_clients, create_client, list_contacts); inputs = shared Zod schemas
  (house style), advertised schemas generated from the same objects;
  the server is a thin HTTP client over the REST API using
  `KIPPLE_API_URL` + `KIPPLE_API_KEY` (dogfoods K1–K4, no in-process domain
  access). (K6) web: the "API & MCP" drawer stub is now a real superuser
  panel (key list: name/prefix/scopes/created/last used/expires/revoked
  state; create with scope checkboxes + optional expiry; the full key shown
  exactly once with copy affordance + one-time warning; revoke with confirm).
  (K7) 37 new tests: api e2e key lifecycle (create/list/revoke, 401
  unknown/revoked/expired, scope 403s, no-mapping 403s, superuser-only
  management, duplicate 409, RBAC-as-creator, last_used_at throttle) +
  REQUIRED client-scoping tests for key-authenticated query routes (a
  contact-owned key sees exactly what its session sees; cross-client 404s;
  contact updates forced public) + shared key-helper tests + mcp unit tests
  (tool schema validation + run() against a stubbed fetch + an in-memory
  MCP transport smoke over the real protocol) + openapi spec tests. Gate:
  lint/typecheck/test/build all green (api 260 tests).
  **Flagged decisions:** (1) scope enum shape = 8 read/write pairs over the
  staff route groups, defined in `@kipple/shared` (PLAN's "small fixed scope
  enum" — deliberately NOT per-route granularity); (2) OpenAPI dep =
  `zod-to-json-schema` @3.25.2 (active, standard) rather than the
  asteasolutions fork (zod 4 peer — would force a monorepo-wide zod bump);
  (3) MCP streamable HTTP runs stateless (no session persistence) — fine for
  the current tool surface, revisit if streaming/server-push is needed;
  (4) rate limiting (PLAN row) is deferred — the key scope gate + per-user
  RBAC are the v1 security boundary; (5) interactive docs page (PLAN row,
  Scalar) deferred — the spec is served and pinned by tests.

- **2026-10-04 (Phase 2, arc #4 — webhooks in/out: signed outbound deliveries + NMS inbound alerts → tickets)** —
  Two-way webhook integration, one superuser panel (system settings →
  webhooks). **Outbound** (`webhooks` + `webhook_deliveries`, migration
  0018): hooks subscribe to the five house ticket events (the same seams the
  rules engine listens to); the runtime-generated 32-hex secret (enc1: at
  rest, masked in reads) HMAC-SHA256-signs every JSON delivery over the raw
  body (`x-kipple-signature`); the delivery row is the audit log and the
  BullMQ `webhooks-deliver` job is only the trigger (email-outbox pattern);
  state machine 2xx = sent, any 4xx = permanent fail-fast, 5xx/network =
  retry 30s→1h ×5; panel gets a test ping, a payload-preview-only delivery
  list, and manual retry. **Inbound**: seven NMS sources (PRTG, Zabbix,
  Watcher, UptimeRobot, Uptime Kuma, OnlineOrNot, custom) POST to the
  unauthenticated `POST /api/webhooks/inbound/{source}/{secret}` — the
  per-source secret in the URL path is the credential (constant-time
  compare; one generic 401 for disabled/absent/wrong; 404 unknown source;
  400 unrecognized payload; 409 while no default client is set). Pure
  per-source parsers normalize vendor bodies (Kuma/UptimeRobot/OnlineOrNot
  shapes source/doc-verified; Zabbix/PRTG/Watcher are contract JSON —
  documented in `docs/DEPLOYMENT.md`, which now carries the full per-source
  recipes incl. the request-line ceiling: the secret can appear in vendor/
  proxy access logs, owner's call, rotation is the remedy); UptimeRobot's
  form-encoded body is parsed from the raw request (JSON fallback). The
  episode state machine on `alert_signatures` (unique source + target id):
  a repeat DOWN updates the open ticket (re-open if closed, never a second
  ticket), an UP closes it, anything else noops. Inbound tickets land on the
  configured default client (alias, `nms:{source}` tag, severity → priority)
  and fire no email/notifications/outbound fan-out (nothing auto-sends; also
  avoids vendor loops). **Panel** (`WebhooksManager`, embedded drawer
  pattern like HoldsManager): per-source enable + full URL (copy/rotate)
  + default-client select; outbound create/enable/delete/ping + deliveries
  with retry. Drawer: webhooks promoted from phase-2 stub. **Tests**: 13
  outbound e2e (independent HMAC recompute vs the stored ciphertext, 4xx
  fail-fast, 5xx backoff, sent-row idempotency, ping, preview-not-payload,
  manual retry, RBAC, disabled-hook silence) + 21 parser fixture tests + 15
  inbound e2e (episode lifecycle, form-encoded body, 404/401/400/409 ladder,
  rotation, RBAC, no-fan-out with a live-hook control, and the required
  client-scoping case for the signature→ticket lookup) + 8 shared schema
  tests. Full gate green: lint clean, typecheck 7/7, 383 tests (api 291,
  shared 50, web 49, mail 30, ui 3), build 4/4. Flags: migration tag 0018
  (0017 belongs to the unmerged PR #155 branch); journal `when` chosen past
  an orphaned row in the shared kipple_test migrations table (fresh CI DBs
  unaffected); inbound has no body HMAC / timestamp / replay window
  (deliberate, documented ruling); eslint ignores two untracked local dirs
  (`workspace_temp/**`, `**/.gate-logs/**`) — inert in CI.

- **2026-09-19 (web: New Ticket button bolder / more legible)** —
  Max: the workspace "+ New ticket" button was "very hard to read". It
  shared the login CTA's 10px / .22em uppercase treatment, which reads
  fine on a full-width login target but is too small on the dense top
  bar. Bumped to `text-xs font-bold tracking-[.14em]` (kept `bg-accent` /
  `text-ink` / `uppercase` so it stays the accent CTA). CSS-only, one
  class string in `WorkspaceView.tsx`.
- **2026-09-19 (web: system settings as left drawer + page, queue rail fixes, presence pulse)** —
  Six UI fixes from Max's 09-19 work order. (1+2) Queue rail rows: the
  selected highlight died on hover (a `hover:` utility in the row's class
  string wins the Tailwind v4 cascade over the selected `bg-ink` band) and
  the label/count sat off-center on `items-baseline` with a 3px padding
  jump on selection — rows now carry exactly one hover rule per state
  branch (selected stays `bg-ink`; unselected hovers to `bg-ink`),
  `items-center` centers label + count, and both branches share `pl-5`.
  (3) Footer GitHub icon was invisible (Phosphor ships no `github`
  ligature — the span rendered nothing): now `github-logo`. (4) The
  topbar "System" button is gone; superusers get a 28px expander rail at
  the far left (sliders glyph) that opens the settings drawer as an
  in-flow column sliding in from the left edge (no fixed overlay;
  `drawer-slide-in` keyframes, reduced-motion safe). (5) Drawer items now
  open the system settings PAGE in the queue area (new `system` view):
  the six superuser panels (profile, appearance/uploads defaults,
  users/invites, SLA, automation, holds) render via a new optional
  `embedded` prop (full-bleed page, no centered modal/scrim) with the
  drawer open and the active row highlighted; `close` (or the expander)
  returns to the queue; clients/self-registration still navigate to the
  clients page; `t`/`/` shortcuts inert on the page. (6) The staff-row
  presence dot in `UsersManager` lost the `presence-dot` pulse class in
  the Swiss rework — restored. Web-only, no API changes; no new tests
  (presentational changes; web's suite is lib-level, no render tests in
  the house).
- **2026-09-19 (fix: personal theme shadow in the instance defaults panel)** —
  A saved instance default could look dead: a per-user `users.theme` row
  (e.g. a pre-upgrade choice) sits above the saved agent default in the
  resolution chain (`preferences.theme ?? fallback`), but the panel neither
  showed the viewer's own row nor applied the new default to the open page
  (the theme only resolved at load). `DefaultsManager` (superuser
  appearance panel) now loads `/api/me` alongside the defaults and surfaces
  the viewer's own choice in a new "your theme" row (empty = default,
  follows the agent default); changing it patches `PATCH /api/preferences`
  and applies live via `resolveThemeChoice` (the same house pattern as the
  topbar picker, optimistic with revert on error). Save now re-reads
  `/api/me` and `applyTheme`s, so a non-shadowed default is visible without
  a reload, and the saved notice names the shadow when a personal theme
  still applies. Intro copy states the precedence; a note line states that
  client branding still wins over the portal default. Web-only — no API or
  schema change (both endpoints pre-existed). Three new `theme.test.ts`
  cases pin the 5th `agentDefault` argument of `resolveThemeChoice`: no
  personal choice → the agent default (or the built-in console when unset);
  a personal choice shadows the agent default. Full gate green, full log
  read: lint clean, typecheck 7/7, 366 tests (ui 3, mail 30, shared 42, web
  49, api 242), build 4/4.
- **2026-09-19 (dep audit — clean the CI audit job)** — `pnpm audit`
  was reporting 7 findings (6 moderate + 1 high), red on the CI `audit`
  job (continue-on-error — cosmetic, but treated as failure). nodemailer
  ×4: GHSA-2x7j-588g-ccc2 (HIGH — quadratic-complexity address parsing,
  remote DoS via a crafted address list, <9.1.0) · GHSA-wmmp-3585-3rmp
  (IDN/Punycode domain allow-list bypass, <9.1.0) · GHSA-cc9r-2j5m-2m83
  (recipient-domain bypass via RFC 5322 comment mis-parse, >=6.9.16
  <9.1.0) · GHSA-8m3c-c648-2xjj (resolveContent() bypass on MailMessage,
  <=9.1.0) → strictest floor 9.1.1, forced through the root
  `pnpm.overrides` (`"nodemailer": "^9.1.1"` — the house pattern, same
  as the 08-31 esbuild override; no code change, the direct dep in
  packages/mail keeps its range and the override pins the resolved
  version). vitest + @vitest/mocker ×2: GHSA-82fw-gwwq-j7x9 (path
  traversal / arbitrary file read, >=2.1.0 <4.1.11) → root devDep
  `vitest` ^3.2.6 → ^4.1.11 (resolved 4.1.11; 5.x not jumped). Lock
  verified: nodemailer 9.1.1 is the only nodemailer in the lock (9.0.6
  transitive + 9.1.0 direct both gone), vitest 4.1.11 +
  @vitest/mocker 4.1.11 (zero 3.x copies). `pnpm audit` — the same
  command the CI job runs — is clean. Full gate green, full log read:
  lint clean, typecheck 7/7, 363 tests on vitest 4.1.11 (ui 3, mail 30,
  shared 42, web 46, api 242), build 4/4.
- **2026-09-18 (Swiss theme, light + dark, issue #149)** — new `swiss` theme
  in the existing 13-token system: `packages/ui/themes/swiss.css` (both modes,
  all 13 tokens, `--radius-app: 0`, Helvetica grotesque stack) + registry entry in
  shared themes (agent + portal surfaces); the registry<->CSS sync test passes by
  lockstep. Square status LEDs: dropped `rounded-full` at the 3 `statusLedClass`
  sites (queue, portal list, ticket detail); presence dots stay round. Workspace
  footer gains a GitHub icon to the project (left, beside version + presence) and
  a centered instance name; `/api/me` now exposes `instanceName` (read from the
  `instance` settings row written at setup) -> `MeResponse` -> `App` ->
  `WorkspaceView`. Flags: light accent = text-safe step 11 (`#b63a00`) — a single
  accent token can't carry the mockup's vivid step-9 solids at text size; dark
  keeps the vivid step 9. Danger red = house values (the mockups never defined
  a red).
  Same session — rework (the approved mockups are the layout spec, not just
  the palette): WorkspaceView rebuilt around the mockup topbar (wordmark +
  WORKSPACE label + underline search + SYSTEM button for superusers +
  + NEW TICKET + square avatar with profile/theme/presence/sign-out
  dropdown); the 5 stat cards + sparkline row are removed (overdue count is
  now inline in the queue head). QueuePane rebuilt: 252px filter rail
  (STATUS group + Assigned to me + CLIENTS group with live counts; selected
  row = accent bar) over ticket cards (square LED, status, number, subject,
  client row, ASSIGNEE/PRIORITY/SLA/OPENED strip, sort cycle in the head).
  New SettingsDrawer (superuser, 340px left overlay) groups INSTANCE/
  PEOPLE/CLIENTS/TICKETING/INTEGRATIONS — General, Appearance, Uploads,
  Users & roles, Agent invites, Clients & branding, Self-registration, SLA,
  Automation, Holds wired to the existing panels; Mail (SMTP),
  Notifications, Audit log, API & MCP, Webhooks are honest stubs (not built
  yet / phase 2). LoginView = one split screen (left branding panel: logo or
  monogram, client name, CLIENT PORTAL, POWERED BY KIPPLE; right: support-
  center hero + 3 steps + underline fields + EMAIL ME A LOGIN LINK +
  self-registration; staff/agent sign-in swaps the right column; all auth
  logic kept). PortalView = two columns: 340px YOUR REQUESTS list (status
  chips with counts, search, accent-bar selection) + detail (meta row,
  updates with rich text + attachment chips, composer with staged chips) +
  new-request modal. Layout is shared across themes (token-driven; swiss is
  the default). i18n: +login.field.name / login.placeholder.name; dead
  login tab/sub keys removed. Same session (follow-up after Max's review):
  rail rows gained right padding on the counts; the topbar search now
  aligns over the tickets column (wordmark + WORKSPACE sit in a 252px
  block matching the rail, search starts at the card-column edge); the
  ticket detail is a right slide-over (58% width, 2px rule, CLOSE button)
  instead of a third flex pane, so the ticket list keeps the full main
  width.
- **2026-09-17 (docs fix — Phase 1 table + status paragraphs current, no code change)** —
  no code change. Hold states (row 14, issue #30) shipped 2026-09-03 —
  migration 0012 (`hold_on`/`hold_since`/`hold_warned_at`), `/api/holds`
  settings, worker auto-close + `ticket.hold_warning` rule event,
  workspace + portal UI — before the plan table and `Current phase`
  paragraph were last updated, so both still listed rows 14–18 as
  remaining; staff per-client restriction (row 15) shipped the same day
  (PR #111), rows 16–18 landed 2026-09-17 (PRs #112–#115). The table now
  reads done on all 18 rows; the `Current phase` paragraph and the
  `AGENTS.md` status paragraph were updated to match. Issue #30 is
  closed (completed) on the board.
- **2026-09-04 (S3-compatible storage adapter, row 18 part 2, issue #34)** —
  attachment storage is now backend-pluggable: local disk under `STORAGE_DIR`
  (default, unchanged) or an S3-compatible object store, activated all-or-
  nothing by env (`S3_ENDPOINT` + `S3_BUCKET` + `S3_ACCESS_KEY_ID` +
  `S3_SECRET_ACCESS_KEY`; plus `S3_REGION`, `S3_FORCE_PATH_STYLE` for
  path-style/IP endpoints, `S3_PATH_PREFIX` key namespace). Zero dependencies:
  the SigV4 client is `node:crypto` + `node:http(s)` (`s3.ts`), PUT/GET/HEAD/
  DELETE + presigned GETs. Downloads of stored attachments on the S3 backend
  302 to a short-lived presigned URL (direct-to-bucket; scope checks run
  first, out-of-scope still 404s) with the DB mime + content-disposition
  applied via S3 response overrides; avatars/logos/uploads ride the same
  storage seam unchanged. Objects are stored without a content-type (the
  house never trusts stored mimes — the DB row mime / magic-sniff wins).
  17 tests (`s3.test.ts`), incl. a mock S3 that independently re-verifies
  every SigV4 signature on the wire.
- **2026-09-03 (attachments v2, part 1: tus uploads + upload settings, issue #34)** —
  chunked (tus-compatible) upload pipeline + superuser upload settings.
  Files stage in `/api/uploads` (`OPTIONS` advertises tus 1.0; `POST` with
  `Upload-Length` + `Upload-Metadata` (base64 filename/mime) creates a
  staging row, `PATCH` appends with `Upload-Offset` in
  `application/offset+octet-stream` chunks — 409 on offset mismatch, 413
  rollback on overshoot, `GET`/`HEAD` for resume state, `DELETE` to abandon;
  all owner-only, foreign/unknown = 404). Staged files attach through the
  SAME `POST /api/tickets/:id/updates` endpoint with `uploadIds` (JSON;
  the v1 multipart path is unchanged): each id must be the caller's own,
  complete, unexpired, on-disk row — moved to the sharded final location
  and marked consumed in the update's transaction (single-use, no reuse).
  Unconsumed uploads expire (`UPLOAD_EXPIRY_HOURS`, default 24h) and are
  swept on the next create. New superuser `GET/POST /api/instance/uploads`
  sets max file size (1–4096MB, was env-only) + an editable MIME allowlist
  (exact or `type/*`; empty = allow all) — enforced on BOTH the tus create
  and the legacy multipart path (415 `mime_not_allowed`); the instance
  setting beats the env; every change audit-logged `instance.uploads`.
  Web: a minimal tus client (`lib/uploads.ts`, 5MB chunks, auto-resume) +
  `useStagedUploads` composer hook — both composers stage on pick with
  per-file progress and send `uploadIds` (the FormData path is no longer
  used); the instance defaults panel gained the uploads section.
  Migration `0016_open_ramp` (uploads table). 21 api tests + 7 shared
  tests (client-scoping case included). Row 18 part 2 (S3-compatible
  storage adapter behind `storage.ts`) is the follow-up PR.
- **2026-09-03 (client self-registration — per-client allowed email domains, issue #33)** —
  Clients can optionally let their own people create portal accounts from
  the login screen, gated by a per-client list of allowed email domains.
  Off by default: `clients.self_reg_domains` (hand-rolled migration 0015;
  this branch carries the unmerged 0014 snapshot for merge-order safety)
  is null unless staff set it. `POST /api/portal/self-register`
  (unauthenticated) always answers `{status:true}`, so the endpoint cannot
  be used to probe accounts or clients; when the email's domain is on an
  enabled client's list and no account exists, it creates the contact
  (+ primary client link) and a portal user (`emailVerified: true` by
  construction — the better-auth unproven-account landmine) with a random
  credential account, and writes a `contact.self_register` audit row
  (null actor). Re-requests are idempotent; staff-created contacts are
  never re-homed or duplicated (a contact linked only to another client is
  left for an admin). The login screen shows a create-account section
  only when `POST /api/portal/branding` reports `selfRegister: true` (no
  account exists + domain enabled), and the web chains the normal
  magic-link request after account creation — the only mail the flow
  sends, through the existing contact gate. Domain matching is exact +
  case-insensitive (subdomains do NOT match); two enabled clients on one
  domain = first by client id wins. Web: ClientManager gains a per-client
  domains field under the branding section. 12 new api e2e tests
  (`self-register.test.ts`) + shared domain-matcher tests.
- **2026-09-03 (agent invites — email token link + MFA on first login, issue #32)** —
  staff can now be admin-invited by email: superuser sends a one-time link
  (`POST /api/invites`, 72h TTL, single-use, sha256-only token storage), the
  invitee creates the account at `/invite/<token>` (email + role come from
  the invite, never the request) and is then locked behind the MFA setup
  screen until a TOTP device is enrolled (per-user `users.mfa_required` flag,
  enforced by an API preHandler gate that allows only `/api/me` + the
  two-factor setup endpoints; the flag self-clears once a verified device
  exists and is one-shot — disabling 2FA later does not re-arm it). `DELETE
  /api/invites/:id` revokes; `GET/POST /api/instance/invites` is the
  "disable signups entirely" kill switch (absent settings row = on).
  `POST /api/users` (direct creation) stays available for the same roles.
  Migration 0014 (users.mfa_required + staff_invites; this branch carries
  the unmerged 0012/0013 snapshots for merge-order safety). 10 tests
  (`staff-invites.test.ts`).
- **2026-09-03 (staff per-client access restriction, issue #31)** —
  `clientScope()` now scopes STAFF too, not just contacts: an admin/agent with
  a `users.client_id` association sees only that client's tickets, clients,
  updates and attachments; no association = unrestricted (the PLAN §3 default),
  superusers are always unrestricted (they are who assigns the associations).
  Closed four pre-existing staff-unrestricted route gaps found while enforcing
  it: `PATCH /api/tickets/:id` now checks the ticket's OWN client (it only
  checked the move target, so cross-client status/priority/assign edits passed),
  `DELETE /api/tickets/:id` gained a scope check, and `GET/DELETE
  /api/attachments/:id` now scope-check every role (contacts-only before).
  Out-of-scope = 404 like contacts (no existence leaks). Deleting a client
  un-scopes its staff via the FK ON DELETE SET NULL. Client creation stays an
  admin surface. 8 tests (`staff-scope.test.ts`).
- **2026-09-03 (self-service magic-link login for staff, issue #98)** —
  agents can now sign into the workspace with an email link: off by default,
  per-account opt-in from profile settings. `users.magic_link_enabled`
  (hand-rolled migration 0013 — NOT NULL DEFAULT FALSE; numbered after the
  in-flight 0012 so either merge order applies cleanly), `POST
  /api/me/magic-link` (staff only, audited `auth.magic_link`; contacts 400),
  and the `sendMagicLinkEmail` gate now sends for opted-in staff instead of
  hard-blocking every non-contact. Org-wide SSO (settings key `sso`) is the
  kill switch: when set, the toggle hides + 400s and no magic link is sent
  for anyone, contacts included — a read-only seam in v1, the writer lands
  with the real IdP integration (Phase 3). `/api/me` gains `ssoEnabled` +
  `user.magicLinkEnabled`; the agent login mode gains a "sign in with email
  link" action with honest helper text (nothing is sent until the account
  opts in). The unauth request response stays enumeration-safe
  (`{status:true}`); the portal contact flow is untouched. 7 new api tests.
  Also fixed a latent landmine this made reachable: app-created accounts
  (company-settings staff + portal contacts) were left `emailVerified`
  false, so a magic-link verify ran better-auth's unproven-account path
  and DELETED the account's sessions + credential row — both writers now
  mark accounts verified by construction.
- **2026-09-03 (real-time presence — SSE event channel, issue #96)** —
  Presence bubbles were static (manual reload / refetch only). New
  `GET /api/events` SSE stream (per-process client registry, 25s heartbeat,
  `reply.hijack()`) — presence is the first event type, and the frame format
  (`event: <name>` + JSON) already carries a generic event name, so later
  types (notification arrival, ticket changes) ride the same connection. The
  presence write sites fan out: the sign-in hook (staff → online) and
  `PATCH /api/me/presence`. Web: the workspace + the users panel listen for
  `presence` frames and patch their row state (EventSource reconnects on its
  own); no new fetches. v1 notes (flagged): fan-out is per API process
  (multi-replica would need a shared bus), and no new presence transitions
  were added (sign-out still leaves the last presence, same as before).
- **2026-09-03 (hold states — waiting on client/vendor, hold timers, auto-close, issue #30)** —
  `tickets.hold_on` / `hold_since` / `hold_warned_at` (hand-rolled migration 0012). `hold`
  was already a status value — the new distinction is WHO the ticket is waiting on. Entering
  hold starts the episode (reason defaults to `client`; switching the reason does NOT reset
  the timer); leaving hold clears all three. New settings row `hold` (GET/POST /api/holds,
  superuser-only write, audited `hold.settings`): `autoCloseDays` + `warnDays`, calendar
  days, warning fires once per episode. Worker tick every 60s (queue `hold`, mirroring the
  SLA tick) fires the new `ticket.hold_warning` rule event (a template+rule can email the
  client — nothing auto-sends) and auto-closes due holds (system update, audit
  `ticket.hold_auto_close`, status_changed rule/notification parity with a manual close,
  resolve-SLA settled). Web: ticket-detail "waiting on" select + "on hold since /
  auto-closes" line, superuser "holds" topbar panel, portal "waiting on X" chip.
  `holdOn`/`holdSince` are contact-visible (status data); `holdAutoCloseAt` is a staff-only
  computed value on the detail. Decision (flagged): holds do NOT pause SLA timers.
- **2026-09-03 (superuser role assignment — promote/demote existing staff, issue #97)** —
  `POST /api/users/:id/role` (superuser-only) grants or revokes the
  superuser role on an existing staff account: `{ role: 'agent' | 'admin' |
  'superuser' }` (shared `UserRolePatch`), 404 unknown, 400 contact targets
  (the standard portal-account message), 400 on an invalid role, audited as
  `user.role` with `{ from, to }`. This is the deliberate promotion path —
  the company-settings create endpoint still never mints superusers
  (superusers come from the setup wizard or a promotion). Superusers stay
  agents: the role only adds the company-management gates, so no capability
  changes elsewhere. Safety: a last-superuser guard returns 400 when a
  demotion would leave the instance without any superuser — a superuser may
  step down (including themself) once another one exists, which keeps the
  hand-off flow (promote B, then demote A) possible while making the
  lock-out state unrepresentable. Web: per-row role select in the company
  settings panel (agent/admin/superuser; confirms when granting or revoking
  the superuser role).
- **2026-09-03 (workspace polish — profile top-left, feed avatars, presence dot in the selector; issues #92/#93/#94)** —
  Batch of three small workspace fixes. New reusable `Avatar` component
  (apps/web): renders the user's uploaded image when present and degrades to
  an initial chip when the image is missing or unreachable (e.g. a contact
  author, whose /api/users/:id/avatar is staff-only), so feeds never show a
  broken image. Ticket detail updates now expose `authorImage` alongside
  `authorName` (the existing users join picks up users.image), and the
  workspace timeline renders a small Avatar next to each update's author.
  The profile chip (avatar + name + role, opens the settings panel) moved
  from the topbar's right side to its top-left corner, and the presence dot
  now sits inside the presence select (absolute, pointer-events-none; the
  select gains left padding) instead of beside it.
- **2026-09-02 (workspace views: Tickets and Clients as first-class views)** —
  the topbar now carries a "tickets" nav button (all staff) and the
  "clients" button (admin/superuser) is a real view switch, not a modal
  toggle: a `view` state (`'tickets' | 'clients'`) replaces the old boolean,
  so the queue and the clients page are peer views and either is reachable
  at any time from the topbar (or the clients page header's close button).
  Fixes the report that the clients page had no way back to tickets, and is
  the first step toward the larger nav revision (the left-rail consolidation).
- **2026-09-02 (fix: web sent an empty JSON body — timer stop / user removal)** —
  the web `request()` helper attached `Content-Type: application/json` to every
  non-FormData request, so body-less requests (the timer-stop POST, the
  user-remove DELETE) carried a JSON content-type with an empty body and
  Fastify rejected them with `FST_ERR_CTP_EMPTY_JSON_BODY` ("Body cannot be
  empty"). The content-type is now set only when the request has a real body.
  Regression test covers body-less POST/DELETE + a body-present POST.
- **2026-09-02 (company settings — add/remove staff accounts, UI triage item 15)** —
  `POST /api/users` (superuser-only; role `admin` or `agent`, default `agent` —
  superusers still come from the setup wizard only) and `DELETE /api/users/:id`
  (self-delete 400, contact targets 400), both audited (`user.create` /
  `user.delete`). The web users panel (item 11) is now the company settings
  view: an add-staff form + per-row remove with confirm; "see status" is the
  presence dot from item 11. Migration 0011 flips tickets.assigned_to /
  tickets.created_by / updates.author_id from ON DELETE NO ACTION to
  ON DELETE SET NULL, so deleting a staff user always succeeds and their
  tickets/updates survive unattributed (the web already renders those nulls).
  Sessions/accounts/2FA/notifications cascade with the user; audit rows
  survive with a null actor. One data trade, flagged in the PR: the
  time_entries cascade drops a removed agent's billing rows with them.
- **2026-09-02 ("Invalid origin" on sign-out / re-sign-in — auth bug fix)** —
  better-auth's origin/CSRF check only runs once a request carries a cookie,
  and `trustedOrigins` was static (`PUBLIC_URL` + the two dev origins), so a
  browser addressed to the instance from any other host (LAN IP, tunnel,
  proxied domain) 403'd `Invalid origin` on every cookie-bearing auth call —
  sign-out failed silently, re-sign-in failed on the login screen. `auth.ts`
  now exports `dynamicTrustedOrigins(request)`: the static list plus the
  origin the request is actually addressed to (`Host`; `X-Forwarded-Host`/
  `X-Forwarded-Proto` only when `TRUST_PROXY=true`, since behind no proxy
  those headers are client-spoofable). CSRF protection is intact —
  better-auth matches the attacker-controllable Origin against this list,
  and `Host` is a forbidden browser header, so a cross-site page's Origin
  still never matches the victim instance's Host. Unit-tested (5 cases
  incl. the spoofed-forwarded-host case); the middleware itself is disabled
  under vitest (`isTest()` → `skipOriginCheck`), which is why the tests
  target the resolver.
- **2026-09-02 (clients as its own page — UI triage item 13)** —
  ClientManager is no longer a modal: the topbar "clients" button now
  swaps the workspace's queue area for a full clients page (new client,
  client list with branding summary, portal branding + logo upload for the
  selected client — the same content it always had, full-width instead of a
  centered dialog). The button carries an active state while the page is
  open, the close button (and opening a ticket from the notification bell)
  return to the queue, and the workspace shortcuts (t / /) are inert while
  the page is showing. No API changes; visibility gating unchanged
  (superuser/admin).
- **2026-09-02 (users ↔ clients + queue client filter — UI triage item 11)** —
  Staff↔client association: users.client_id (migration 0010, text nullable,
  FK to clients.id, ON DELETE SET NULL). GET /api/users now joins clients, so
  every staff row carries clientId + clientName (contacts are still
  excluded). PATCH /api/users/:id assigns — or clears with null — a staff
  user's client: superuser-only (company-management bar, same class as
  add/remove agents), 404 unknown user, 400 when the target is a contact,
  404 unknown client, audited as user.client. Association and display only
  this round: clientScope() is contacts-only and untouched, so no scoping
  changes (staff client restriction stays a separate backlog row). Web: new
  UsersManager panel (DefaultsManager shell pattern) behind a superuser-only
  "users" topbar button — per row a presence dot + name + role badge +
  email + client select (no client + each client), PATCH on change and
  refresh; QueuePane gains a client filter select (shown when more than one
  client exists, sorted by name, default all) above the search row. Seven
  new API tests: list shape + contact exclusion, assign + audit row,
  null-clear, agent 403, unknown-user/unknown-client 404s with state
  unchanged, contact-target 400, and FK set-null on client delete.
- **2026-09-02 (portal branding round 2 — login screen logo + footer link, same PR #83)** —
  Pre-sign-in branding for the login screen: POST /api/portal/branding { email }
  (no auth) resolves email -> contact -> primary client (isPrimary first, the same
  contact_clients link /api/me uses) and returns { clientName, logoUrl } — an
  external URL as-is, an uploaded-logo key as /api/portal/logo?email=… ; unknown /
  staff / invalid emails return nulls (400 on a bad body). GET /api/portal/logo
  re-resolves the email on every request (the storage key never appears in the
  URL, so files are not addressable by path) and serves with the magic-sniffed
  content type. Exposure = the client's own public login branding only, same
  enumeration class as the magic-link flow. LoginView (client mode) shows the
  client name + logo (debounced fetch, falls back to KIPPLE for unknown
  emails); the workspace footer's "kipple v0.1.0" is now a link to
  https://kippleticket.com/. Seven new tests: known contact → resolvable logo
  (byte-exact, unauthenticated) · case-insensitive email · nulls + 400s ·
  external-URL untouched (key-serve 404) · no cross-client leakage · primary
  client wins on multi-link contacts · logo-removal stops serving.
- **2026-09-02 (client logo upload — UI triage item 9)** — Real file upload for the
  client portal logo. Design (no migration): an uploaded logo lives in the sharded
  STORAGE_DIR as `client-logo-<clientId>` and `branding.logoUrl` holds that key (the
  shared schema now accepts a URL or the key form); full URLs in `branding.logoUrl`
  stay external and untouched. API: POST /api/clients/:id/logo (staff, scoped,
  multipart, png/jpeg/webp/gif, LOGO_MAX_MB default 2, 413/415 + partial-file
  cleanup), GET (staff + in-scope contacts, content type magic-sniffed on serve),
  DELETE (removes the file + clears the key). File lifecycle: a PATCH
  /api/clients/:id that replaces or clears a key-form logoUrl deletes the stored
  file; DELETE /api/clients/:id deletes the file. storage.ts now exports
  maxLogoBytes/sniffImageMime/streamImageFile (the avatar routes reuse
  streamImageFile). Web: ClientManager gains upload/remove buttons + preview
  (key resolves to the serve route); the portal header/favicon use clientLogoSrc()
  (URL as-is, key → serve route). Seven API tests: upload/serve/audit, 415s,
  delete, external-URL untouched, contact scoping, PATCH branding:null file
  cleanup, 413 oversize.

- **2026-09-02 (user settings — CI fix on PR #81)** — The CI `check` job was red on
  `pnpm typecheck`: the six hand-rolled 400/415 responses in the profile routes passed
  plain strings to `badRequest()`, which takes a zod `ValidationFailure` only. Replaced
  with the house raw `{ error, message }` objects (the notifications presence-route
  pattern) — identical wire shape to what `badRequest` produces — and dropped the now
  unused import. Local gate hardened the same pass (`set -e`, so a red step can no
  longer slip past `GATES_DONE`) and re-run with the full log read: lint clean,
  typecheck 7/7, 113 api tests green (profile 6/6), build ok.

- **2026-09-02 (user settings page — batch C of the UI triage)** — Self-service settings panel
  (workspace topbar, click your name): profile fields **name/email/phone/address/primary office**
  (new `phone`/`address`/`office` columns on users, migration 0009; /api/me/profile with
  validation + email-uniqueness 409 + audit), **profile picture upload** (single png/jpeg/webp/gif,
  magic-sniffed content type on serve, sharded storage under the existing STORAGE_DIR pattern,
  users.image stores only the storage key, /api/me/avatar GET/POST/DELETE + /api/users/:id/avatar
  for staff lists), and **password change** via better-auth's /api/auth/change-password. The topbar
  shows the avatar next to the name when set.


- **2026-09-02 (instance defaults — batch B of the UI triage)** — The superuser now picks
  both company defaults in one panel (workspace topbar, superuser-only): the **agent default
  theme** (staff fallback is now user preference ?? agent default ?? console — the hardcoded
  console is gone) and the **portal default theme** (the settings 'theme' row the portal
  already fell back to; client branding still wins over it). New superuser-only
  `GET`/`POST /api/instance/defaults` (validated against the shared ThemeId enum, audited,
  null = built-in default) and `/api/me` now exposes the resolved `agentDefaultTheme` so the
  web applies it at load. "default" in the agent theme picker (batch A) now means company
  default end to end.


- **2026-09-02 (workspace polish — batch A of the UI triage)** — Five small items from
  the 09-02 #kipple-work UI list (each re-verified against code before building): staff
  presence now resets to **online on every sign-in** (better-auth session-create hook;
  the self-service picker stays the override; contacts are portal users and are left
  untouched), a **theme picker in the workspace topbar** (agent-surface themes +
  "default" = company fallback, wired to the existing /api/preferences seam), **generic
  setup-wizard placeholders** (no real names, no MSP wording), the **SLA button now
  superuser-only** (it was visible-but-dead for other staff), and a **pulsing colored
  presence dot** next to the presence select (CSS-only, no assets).


- **2026-09-02 (iconography — Phosphor, light weight — issue #7)** — Web icon pass on
  the locked spec: @phosphor-icons/web v2.1.2 (MIT; a ligature-font system — per-weight
  CSS, Vite bundles the woff2 so the app stays self-hosted, no CDN) + a thin
  `PhosphorIcon` wrapper (light = default weight, `filled` = fill-weight state toggle,
  a11y label passthrough). Slots: notification bell icon-only with the required
  filled=unread / outline=cleared mapping off the poll count, queue search field, +new,
  queue-row created date, ticket detail opened stamp, paperclip on every attachment chip
  (workspace + portal timelines and composer chips), composer attach/send buttons, and
  Link/Image in the rich-text toolbar (title tooltips already existed). Motion is
  whole-icon CSS only, zero custom/split assets: bell arrival wiggle (one-shot keyframe,
  top-anchored, re-armed on animationend), gear hover-turn, users hover-bob, paperclip
  hover tint. Filter chips, stat cards and SLA chips deliberately stay text-only.

- **2026-09-02 (agent-notes visibility + ticket created date — PR #5)** — Two
  asks from #kipple-work: staff-only internal notes in-line with the other
  replies (one chronological thread), and the ticket created date visible on
  each ticket. Recon: the internal-notes backend already ships on main
  (08-30 session) — `updates.kind` public/internal/system, contacts forced
  public on both the JSON + multipart update paths, `loadTicket` filters
  kind=public for contacts at the query layer, attachment download 404s
  internal files, `queueTicketReply` skips internal (never emailed), and the
  `update.create` audit row carries kind. It was just invisible until the
  deploy fix (PR #1) made the stack reachable. This PR adds, all in
  `@kipple/web` (no schema change, no migration): (1) the workspace timeline
  renders an internal update as a distinct card — warn border/background + an
  `INTERNAL NOTE` badge — so staff-to-staff notes are recognizable inside the
  one chronological thread (public + internal interleaved by createdAt,
  unchanged); (2) the queue list rows show the ticket created date
  (`shortDate` = MM-DD local) beside the relative updated time, with a full
  `opened <stamp>` tooltip — the ticket detail + portal headers already
  showed `opened <stamp>`. Web test: `shortDate` (1). Verified live on the
  merged PR #4 stack: an internal note interleaves in the workspace timeline,
  the portal (contact) API returns public-only and the rendered thread omits
  the note, an internal note enqueues no outbox row, and the audit row
  records kind=internal. Gates green (lint/typecheck/test/build; web 36
  tests).

- **2026-09-01 (rich text editor — workspace + portal composers)** — TipTap v3 editor
  for ticket updates (request from #kipple-work: the plain textarea was too plain
  — image embeds, font control, full formatting). See the "Rich text editor" bullet
  in What's live for the full shape. Storage stays `updates.body` (now
  sanitized-friendly HTML); no new table, no migration. Sanitizer = DOMPurify
  allowlist + URI-scheme allowlist + attribute hook (data:/javascript: stripped)
  — stored bodies are re-sanitized on every render, legacy plain text keeps
  rendering via the escape path. Email egress: `enqueueOutbox` now strips HTML to
  plain text (shared `htmlToText`) so the SMTP transport never carries markup.
  Images v1 = URL embeds (absolute app paths work for existing attachments); inline
  upload endpoint = follow-up. Deps added to @kipple/web: @tiptap/{react,starter-kit,
  core,extension-image,extension-placeholder}, dompurify, jsdom (dev) — link +
  underline are configured through StarterKit v3 (which bundles them; importing
  the extensions separately double-registered and threw duplicate-extension
  warnings). Editor CSS targets `.tiptap.rich-editor-area` (the editor root is
  one node carrying both classes — a descendant selector never matched, so list/
  paragraph/code styling was silently dropped in the editor while the rendered
  `.rich-text` body was fine). Gates: lint/typecheck/test/build green (195 tests).
  Screenshots + PR follow in #kipple-work.
- **2026-09-01 (docs audit pass + merge records — this fix)** — Post-merge audit of README/AGENTS/PLAN/STATUS against the code + commit history (triggered from #kipple-work after PR #2). Findings + fixes: README was stale on attachments v1 (roadmap row + Status section still listed it as remaining — shipped as item 13, merged 1a1b36b 06:56 CDT; plus the apps/mcp Phase 2 marker in "The stack") · AGENTS.md "12-item plan table" wording predates the item-13 row (the table is now 18 rows: 13 done + 14–18 backlog) + the layout line named a nonexistent docs "API reference" · PLAN §4 data model had `audit_logs` (actual table = `audit`) and no phase markers on the unbuilt tables (api_keys/webhooks/integrations/sync_logs = Phase 2; notification_streams/notification_log = Phase 3). This pass also records the docker-deploy fix session (bullet below), which never made it into this file, and both 09-01 merges: PR #1 (docker deploy, 8871703) merged 02:00 CDT (bdbcf1a); PR #2 (attachments, 3d9b563) merged 06:56 CDT (1a1b36b). Docs only, no code changes.
- **2026-09-01 (docker deploy fix — PR #1, merged 02:00 CDT, bdbcf1a)** — "Won't launch" from a fresh clone, three root causes: (1) Mode A compose (BYO proxy) published no ports — stack came up but was unreachable outside the compose network → `API_PORT` published (`${API_PORT:-3000}:3000`) + `.env.example` entry; (2) the api image shipped without the Drizzle migrations — zero tables on first boot, setup wizard 500 → COPY `apps/api/drizzle` into the image; (3) the worker healthcheck ran `ps -p 1` on BusyBox alpine (no procps) → `grep -q node /proc/1/comm`. Verified from scratch: 4 containers healthy, /healthz 200 from host, 13 tables migrated, full UI pass (wizard → client → ticket #1). Committed 8871703 (branch fix/docker-launch), merged 02:00 CDT (bdbcf1a).
- **2026-09-01 (item 13 — attachments on updates, v1, done)** — First
  backlog row of Phase 1. `attachments` table (migration 0008,
  cascade-deletes with the update) + local-disk storage under
  `STORAGE_DIR` (default `/app/storage` in the api image, backed by the
  new `storage-data` named volume in both compose files; per-file cap
  `ATTACHMENT_MAX_MB`, default 25MB). `POST /api/tickets/:id/updates` is
  now dual-mode: multipart (fields kind/body + 1–10 files, at least one
  file required; contact uploads forced public) or the original JSON
  body-only (unchanged). Files stream to disk with a byte counter —
  overflow = 413 `file_too_large`, and the update row + attachment rows
  commit in one transaction with partial files cleaned up on any
  failure. Download `GET /api/attachments/:id` (session cookie; contact
  visibility = public updates on their own clients' tickets,
  out-of-scope/internal 404; attachment disposition with UTF-8 filename*
  + nosniff); staff `DELETE` removes row + file and audit-logs
  (`attachment.delete`). Disk path = server-generated id under a 2-char
  shard; the client filename is display data only (traversal-safe by
  construction — tested). Web: `api.uploadUpdate` (FormData, the
  JSON content-type skipped so fetch sets the multipart boundary),
  `formatFileSize` helper, file picker + removable chips in both
  composers (workspace TicketDetail + portal reply box; send enabled
  with files even when the text is empty), attachment chips in both
  timelines. Deploy: `api.Dockerfile` creates /app/storage owned by the
  kipple user (the named volume inherits it); both compose files add the
  env + `storage-data` volume (and the proxy file's worker healthcheck
  got synced to the Mode A BusyBox fix: `grep -q node /proc/1/comm`);
  `.env.example` documents both vars; DEPLOYMENT.md notes storage-data
  goes in the backup. 11 new api e2e tests (upload/list/disk, byte-equal
  download + headers, contact scoping incl. internal 404 + cross-client
  404, staff delete + audit, contact 403, 413 + no orphan files,
  traversal filename, >10 files, JSON path) + 4 web unit tests; full
  gate green.
- **2026-09-01 (deploy folder + no-proxy compose)** — Renamed `infra/` →
  `deploy/` and moved `.env.example` into it (everything deployment-related
  in one folder; a Portainer user grabs one folder). Split the reverse proxy
  out of a compose profile into a second self-contained file:
  `deploy/docker-compose.yml` (Mode A — BYO proxy, no proxy container, no
  published ports) and `deploy/docker-compose.proxy.yml` (Mode B — same core
  + bundled Caddy with auto-HTTPS, Caddyfile inlined in the `CADDYFILE` env
  var since Portainer CE cannot resolve relative bind mounts). Self-contained
  on purpose: Portainer CE deploys a single file per stack, so keep the core
  services in sync across both files (noted in both file headers + AGENTS.md).
  The only remaining compose profile is `dev` (mailpit/adminer).
- **2026-09-01 (docs accuracy pass, no code changes)** — Reviewed the
  item-12 code against the docs: `normalizeBranding`/
  `brandingValidationError` in `apps/api/src/routes/clients.ts`,
  `ClientBranding` + `portalThemes()` in `packages/shared/src/themes.ts`,
  and `resolveThemeChoice` precedence in `apps/web/src/lib/theme.ts` all
  match what STATUS/AGENTS/README claim. Verified claims against code:
  `apps/mcp` is still a 54-line scaffold, there is no OpenAPI/Swagger
  layer yet, and no `api_keys`/`webhooks` tables — so the README's
  "What it does" table overclaimed. Trimmed it to mark M365/Google mail
  providers, OpenAPI 3.1 + webhooks + scoped API keys, the MCP server,
  CSV/Invoice Ninja time export, SSO, chat-channel notification streams,
  and all integrations as Phase 2/3 (and dropped "command palette", which
  is not built). Roadmap row now says backlog (not "finishing") for the
  remaining Phase 1 scope. Also since the last bullet: README header
  switched to the new white wordmark with baked-in drop shadow
  (`logos/logo-wordmark-white-shadow.png`, `d6c64b0`) so it reads on
  GitHub's light background, and local `.opencode/` agent config is
  gitignored (`50b3510`).
- **2026-08-31 (item 12 — per-client portal branding, done)** — Last of
  the 12-item Phase 1 plan table. `clients.branding` (existing jsonb
  column) is now `{ themeId?, accent?, logoUrl? }` via a new
  `ClientBranding` schema in `@kipple/shared` (+ `portalThemes()`/
  `isPortalTheme()` helpers and a new `@kipple/shared/themes` subpath
  export so the browser bundle never loads the node:crypto index).
  Client create/patch validate `themeId` against the portal-surface
  themes and normalize `{}`/null; `/api/me` returns the contact's own
  primary client branding. Web: `resolveThemeChoice` takes branding
  (precedence: user pref > client branding > instance theme), accent
  overrides `--color-accent` portal-only, PortalView shows the client
  logo + favicon, and a new `ClientManager` modal (superuser/admin)
  edits theme/accent/logo per client and can create clients. 9 api e2e
  tests (incl. cross-client scoping), 5 web unit tests; full gate green
  (166 tests, build 4/4). Remaining Phase 1 PLAN.md scope tracked as
  backlog rows 13–17.
- **2026-08-31 (dep audit cleanup)** — `pnpm audit` was reporting 13
  findings, all in nodemailer (addressparser DoS, SMTP command injection,
  CRLF header injection, jsonTransport disableFileAccess bypass, OAuth2 TLS
  validation — collectively requiring ≥9.0.1), reachable two ways: our
  direct `^7.0.3` (SMTP provider) and transitively via
  `imapflow@1.0.200`'s pinned nodemailer 7.0.9. Bumped `@kipple/mail` to
  nodemailer `^9.1.0` and imapflow `^1.0.200 → ^1.7.6` (1.7.x dropped its
  nodemailer dependency entirely, so the vulnerable transitive copy is
  gone). Our usage is stable core API only — no code changes. Gate green:
  `pnpm audit` clean, lint, typecheck 7/7, 152 tests (incl. the live-IMAP
  ingest e2e and live-SMTP outbox e2e that exercise both libs), build 4/4.
  Pushed `774cbdb`.
- **2026-08-31 (Docker image build fix)** — All three `docker/*.Dockerfile`
  build stages copied only a subset of workspace `package.json` files before
  `pnpm install --frozen-lockfile`; pnpm links `workspace:^` deps only for
  members present at install time, so `@kipple/mail`/`@kipple/api` were
  unresolvable and esbuild failed ("Could not resolve mailparser"). Every
  build stage now copies all seven workspace manifests before install.
  Verified by stage simulation (web+api+worker+mcp all build); the GHCR
  image workflow now produces working images. Pushed `c568e00`.
- **2026-08-31 (item 11 web — done)** — Finished plan item 11.
  `NotificationBell` (30s poll, unread badge, mark-all-read, click →
  ticket + mark read). `AutomationManager` superuser modal with two
  tabs: templates (edit/enable/create/delete + rendered preview against
  the selected ticket) and rules (list + on/off, editor for event/
  match/action, "what would fire" dry-run via `/api/rules/test`).
  Header presence picker. Dashboard: `overdue` tile (breached SLA lines
  on active tickets) + 14-day opened/closed `Sparkline` strip
  (`dailySeries`). 2 new web unit tests; full gate green (152 tests).
- **2026-08-31 (item 11 backend)** — Email templates, rules engine,
  in-app notification center, presence API (all backend, no web UI yet).
  `email_templates`/`rules`/`rule_runs`/`notifications` (migration 0007).
  Templates: 4 defaults seeded at setup, all disabled; `{{dotted.path}}`
  rendering; preview endpoint renders against a real ticket. Rules:
  event match (created/status_changed/reply/updated + status/priority/
  client/tags/staffOnly) → one action (send_template/assign/add_tag/
  set_status/webhook-HMAC); fired from ticket routes, every run logged to
  `rule_runs`, `POST /api/rules/test` dry-run preview. Notifications fan
  out to the assignee only (never the actor): assigned/reply/status
  change + SLA breach (hooked into `emitSlaEvent`). Presence:
  `PATCH /api/me/presence`. Gotchas found: const-destructured row
  reassignment crashes the route (re-read after rule actions, return the
  fresh row); test `wipe()` must delete `slaPolicies` too (leftover
  defaults from earlier runs break later suites); outbox rows share
  `createdAt` ties — test by ticketId, not list position. 10 new e2e
  tests; full gate green (150 tests).
- **2026-08-31 (SLA workspace UI)** — Finished plan item 10. `lib/sla.ts`
  (web): `queueSlaState` (breached > at_risk > pending, closed = none),
  `slaRemainingMinutes` (business minutes left, clamped at 0),
  `formatRemainingMinutes` ("2d 4h"/"3h 20m"/"45m"/"due"), state
  class/label maps — 5 new unit tests. `api.ts`: SLA fields on
  `TicketRow` (the API strips them for contacts), `SlaPolicy`/`SlaConfig`
  types, endpoints `slaConfig`/`slaSetEnabled`/`slaSetBusinessHours`/
  `slaCreatePolicy`/`slaPatchPolicy`/`slaDeletePolicy`, `slaPolicyId` in
  patchTicket. TicketDetail: SLA strip under the staff controls —
  response + resolve chips (state, due stamp, remaining business minutes)
  and a per-ticket policy override select (inherited | each policy).
  QueuePane: compact `sla <state>` chip on rows with a due time.
  WorkspaceView: loads `/api/sla/config` (init + 30s poll), `sla` header
  button (enabled = ok-colored; only superusers open the manager), renders
  `SlaManager`. `SlaManager.tsx`: superuser modal — enable/disable,
  business-hours editor (IANA timezone + 7 per-day start/end time inputs,
  blank day = off, start<end checked client-side), policy list (default
  radio, targets summary `u 60/240 · h 120/480 · …`, delete with confirm),
  add-policy form (name + 8 numeric target inputs in a priority grid);
  every action refetches config + list + detail. Build fix: web now
  imports the math from `@kipple/shared/sla` (new subpath export) because
  the shared index re-exports `crypto.ts` (node:crypto) which rollup
  refuses for the browser bundle. Verified: lint/typecheck (7)/test (140,
  incl. 9 api + 5 web SLA tests)/build (4) green.
- **2026-08-31 (SLA backend)** — Built the backend half of plan item 10.
  Shared: `sla.ts` — `BusinessHours` (IANA tz + per-day windows, ISO days
  Mon=1..Sun=7; default Mon–Fri 09:00–17:00 UTC), `isBusinessMinute`,
  `businessMinutesBetween`, `addBusinessMinutes` — minute-stepped so DST
  shifts are exact; a whole minute counts when it overlaps the range by ≥30s
  (minute-aligned due times are exact, `now` rounds at the 30s mark);
  `SlaTargets` (per-priority response/resolve targets, 5 min–90 days).
  Schema (migration 0006): `sla_policies` (unique name, targets jsonb, one
  `is_default`), `clients.sla_policy_id`, tickets gain `sla_policy_id`,
  `sla_response_due_at`/`sla_resolve_due_at`, `sla_response_at`/
  `sla_resolved_at`, `sla_response_state`/`sla_resolve_state`. API
  `src/sla.ts`: settings load/save (`sla` + `business_hours` keys), policy
  CRUD (default demotion), `applySlaToTicket` (resolve precedence
  ticket > client > default, recompute from now; clears fields when off /
  no policy), `markTicketResponded` (first staff reply: met = instant
  event, late = state only so the tick announces the breach once),
  `markTicketResolved` (close: met/breached both emitted — a closed ticket
  leaves the tick scope), `tickSla` (open tickets: at risk at ≥75% elapsed,
  breach past due; each transition = one `system` update + audit row).
  Routes `routes/sla.ts`: `/api/sla/config`, `/api/sla/settings`,
  `/api/sla/business-hours`, `/api/sla/policies` CRUD (writes superuser-only,
  duplicate name 409 via `error.cause.code 23505`). Ticket routes: create
  applies SLA + staff body replies count as the first response; patch
  recomputes on priority or `slaPolicyId` change and settles resolve on
  close; both re-read the row so responses carry the fresh due times;
  contact responses strip all SLA fields. Worker: `sla` BullMQ queue with a
  60s `upsertJobScheduler` repeatable `tick` job. 9 new api e2e tests
  (off by default, CRUD + RBAC + business-hours validation, precedence,
  recompute, met-on-reply, deterministic past-date at-risk→breached tick,
  met-on-close, contact field hiding, disable). Verified: lint/typecheck/
  api tests (70)/shared tests (21) green; build pending with the web half.
  Next: SLA display in the workspace (detail countdown + queue badges) and a
  superuser policy/business-hours/enable modal.
- **2026-08-31 (time tracking v1)** — Built plan item 9. Schema:
  `time_entries` (migration 0005) — ticket/agent/client refs, `started_at`,
  nullable `duration_s` (NULL = running timer), `billable`, `note`;
  client id denormalized from the ticket at entry time. Service rules: one
  running timer per agent (checked in the route, 409 with the running entry
  on conflict — single-tenant low-concurrency model, no partial index),
  stop rounds to ≥1s, manual entries 1s–24h (zod in shared:
  TimeEntryStart/Manual/Update/View). API `routes/time.ts`: start/stop/
  entries/list/active/patch/delete; list accepts ticketId/clientId/agentId/
  billable/running/completed/from/to and is client-scoped (contacts see
  only their clients' entries, staff all); mutations are staff-only and
  ticket-scoped (out-of-scope = 404); every action audit-logged
  (time.start/stop/entry/update/delete). Web: `TimePanel` component in the
  ticket detail (ticket totals incl. billable, START TIMER / STOP · 00:05:12
  live tick, completed-entry list with per-row billable checkbox + delete,
  collapsible manual form: datetime-local + minutes + billable + note);
  active-timer chip in the workspace header (30s poll + 1s tick, click =
  stop); `T` keyboard shortcut toggles the timer on the selected ticket
  (via a ref to dodge the once-mounted keydown effect); `formatDuration` +
  `formatClock` helpers + tests. 6 new api e2e tests (start/409/active,
  stop/double-stop, manual + validation, scoping 404s, list filters +
  patch/delete + audit actions, contact list scoped to own client + 403 on
  mutations). Verified: lint/typecheck/test (114 tests)/build green.
  Follow-ups: CSV export (Phase 2, §8b), Invoice Ninja draft invoices
  (Phase 2), calendar blocking + call-log time entries (Phase 3), MCP
  start_timer/stop_timer tools (Phase 2).
- **2026-08-31 (client portal + magic link)** — Built plan item 8. Auth:
  better-auth's built-in `magicLink` plugin (found in the 1.7.2 dist — it has
  `sign-in/magic-link` + `magic-link/verify`, hashed tokens, single-use
  atomic consumption, built-in rate limit; it mints the session + signed
  cookie inside its own pipeline, so no hand-rolled cookies). Its one flaw —
  `sendMagicLink` fires for ANY email — is neutralized in our hook
  (`sendMagicLinkEmail` in `apps/api/src/mail.ts`): only existing local
  contact users get a link (outbox-queued, subject "Sign in to {instance}"),
  unknown/SSO/staff emails are silently skipped while the API still answers
  `{status:true}` (no enumeration, no spam, no account probing).
  `disableSignUp: true` + 600s expiry + 5/10min rate limit. The
  "signups closed after first user" rule moved from a better-auth
  databaseHook (which blocked ALL user creation) to an intercept in
  `auth-routes.ts` (403 on public `sign-up/email` once users exist) so
  staff can provision accounts server-side. New staff endpoint
  `POST /api/contacts/:id/portal` provisions a contact's portal user
  (idempotent; 409 if the email belongs to a different user; random
  credential password so email+password sign-in can't work — magic link is
  the only door). `/api/me` now returns `primaryClient` for contacts.
  Web: login view gained client/agent tabs (client = email → magic link,
  "check your inbox" state); new `PortalView` (request list with status
  chips + `/` search, thread view, reply box, new-request modal, 30s
  polling) and App routes by role (contact → portal, staff → workspace);
  `Field` supports `type="textarea"`; `filterPortalTickets` helper + 3
  tests. 8 new api e2e tests (provision idempotency, full
  send→verify→/api/me round trip, token single-use, unknown/staff/no-portal
  negative cases, sign-up block, contact-scoped list/create/reply-forced-
  public). Verified: lint/typecheck/test (106 tests)/build green.
  Follow-ups: no agent-UI for portal provisioning yet (endpoint is live +
  tested); staff magic-link opt-in (per PLAN: per-account flag + superuser
  policy) not implemented; domain-gated client self-registration (off by
  default) not implemented — contacts without a portal account get no link.
- **2026-08-31 (Portainer deploy session)** — Made `infra/docker-compose.yml`
  deployable as a Portainer CE stack. Key change: dropped the `./Caddyfile`
  bind mount (relative-path volumes are a Portainer Business Edition feature,
  so CE uploads of the proxy profile would fail) — the Caddyfile is now
  inlined in the caddy service's `CADDYFILE` env var, written at container
  start; `infra/Caddyfile` stays as the documented copy-paste config for
  BYO-proxy hosts (keep the two in sync). Verified against Portainer
  docs/issues which compose features its stack deployer supports:
  `depends_on: condition: service_healthy` works (portainer/portainer#11757),
  profiles activate via the `COMPOSE_PROFILES` stack env var (one value or `*`;
  comma lists are a known bug, #13033), and `healthcheck.start_interval` must
  be avoided. Added compose-level healthchecks to api (`/healthz`) and worker
  (node-process liveness — placeholder until the email pipeline adds a real
  endpoint) so every service has one. Wrote `docs/DEPLOYMENT.md` (env var
  reference, CLI + Portainer CE/BE deploys, Mode A/B proxy recipes, backups,
  MCP-as-stdio note) and a `COMPOSE_PROFILES` section in `.env.example`.
  Another session's in-flight `packages/mail` + `packages/shared` crypto files
  were left untouched and uncommitted.
- **2026-08-31 (email inbound)** — Built plan item 6. `@kipple/mail`:
  `parseEmail`/`parseSimpleMail` (mailparser; Message-IDs normalized
  case-insensitive, brackets stripped), `extractThreadSignals` (alias in To,
  `[KIP-n]` subject tag, References/In-Reply-To set), `cleanEmailSubject`,
  IMAP helper (imapflow pinned `~1.0.200` — the 1.7 line renamed the API:
  `mailboxOpen`/`exists`/`fetch`, no `message` event); 5 fixture `.eml`
  files (alias reply, subject tag, references-only chain, unicode
  Q-encoding, unknown sender) + 30 tests. API: `email_messages` table
  (migration 0004, `message_id` unique = the idempotency key), `src/ingest.ts`
  — dedupe via onConflictDoNothing, match order alias → subject → thread
  (inbound message ids ∪ outbound `email_outbox.message_id` normalized in
  SQL ∪ `updates.email_meta->>'messageId'`) → known contact creates a ticket
  on the primary client (alias assigned, Re:/Fwd: stripped from subject);
  unknown sender = no ticket (logged as `unknown_sender`); contact without a
  client = `skipped_no_client`; every result audit-logged. Inbound updates
  are public, authored by the contact's portal user when one exists, and
  stamp `email_meta.messageId` so future threads match. Mail stays unseen
  (readOnly box) — rescans are safe because of the dedupe. `GET/POST /api/imap`
  + test-connection (password encrypted at rest like SMTP). Worker:
  `runIngestLoop` — connect → catch-up scan of unread (capped 100) →
  `exists`-event live pickup (prevCount+1..count) → IDLE (imapflow
  re-issues), exponential reconnect backoff 5s→5min, 30s poll when not
  configured. 8 new api e2e tests. Verified: lint/typecheck/test (95
  tests)/build green + worker bundle smoke (boots, both workers ready).
  Open follow-ups: no retry path for `unknown_sender` messages (add contact
  later, message stays logged); bounce handling (marks contact bounced)
  still needs inbound feedback; `email-ingest` BullMQ queue now only holds
  the scaffold placeholder (IMAP runs in-process in the worker).
- **2026-08-31 (email outbound)** — Built the §5b outbound pipeline.
  `@kipple/mail`: provider interface (`send`/`testConnection`/`status`),
  generic SMTP provider (nodemailer), `deliverOutbox()` status machine
  (queued→sent/failed, 5 attempts, exponential backoff 30s→1h, permanent
  errors fail fast) — 21 unit tests incl. live round-trips against a local
  `smtp-server`. `@kipple/shared`: `EmailSettings`/`StoredEmailSettings`
  schemas, outbox job/status schemas, queue name, AES-256-GCM at-rest
  encryption (key derived from AUTH_SECRET, `enc1:` prefix). API: extended
  `email_outbox` (from/from_name/body/reply_to/message_id/attempts/
  next_try_at, migration 0003), `src/mail.ts` (enqueue is DB-first — the row
  is the audit log; BullMQ is the trigger, so a Redis blip loses no mail),
  `routes/email.ts` (`/api/email` GET/POST + test-connection, `/api/outbox`
  list/provider/test/retry), staff public updates + staff ticket-creates with
  a body enqueue the client reply (Reply-To = ticket alias, `[KIP-{n}]`
  subject tag, recipient = primary contact then any contact with an email;
  no email settings or no contact email = silent no-op — nothing auto-sends).
  Worker: `email-outbox` BullMQ worker reuses the API's `processOutboxJob`
  wiring (workspace dep on `@kipple/api`, imports `@kipple/api/src/mail`);
  keeps the `email-ingest` placeholder. CI: added Redis service (BullMQ).
  API e2e: 10 new outbox tests (encrypt at rest, masking, enqueue, no-op
  cases, SMTP delivery with header assertions, idempotency, retry). Verified:
  lint/typecheck/test (78 tests)/build green; worker bundles (2.6MB).
  Open: inbound (item 6) — needs the `updates.email_meta` thread id wired
  from Message-ID, and bounce handling (item 5 follow-up, marks contact
  bounced) when inbound lands.
- **2026-08-31 (audit follow-up)** — Cleared the `pnpm audit` job failures
  (was 11 vulns: 1 critical, 2 high, 8 moderate). Bumped `vitest` ^2.1.0 →
  ^3.2.6 (resolved 3.2.7; clears the critical Vitest-UI advisory and the
  vite 5.4.21 / esbuild 0.21.5 cluster it pulled in), `esbuild` ^0.24.0 →
  ^0.25.0 (resolved 0.25.12), `@fastify/static` ^8.0.0 → ^10.1.2 (resolved
  10.1.3; no code changes needed — usage is `{ root }` + `sendFile`). The
  last path, `drizzle-kit > @esbuild-kit/core-utils > esbuild@0.18.20`
  (esbuild-kit is unmaintained, drizzle-kit 0.31.10 is still latest), is
  pinned with a nested pnpm override
  `@esbuild-kit/core-utils>esbuild: ^0.25.12` in the root `package.json`
  (`pnpm.overrides`). `pnpm audit` is now clean. Verified: lint/typecheck/
  test (46 tests, incl. vitest 3 in all 5 test packages)/build green, plus a
  live HTTP smoke of SPA static serving + deep-route fallback on
  `@fastify/static` 10.
- **2026-08-31** — Fixed the failing CI build (run 6 on `dd8e23e`: `pnpm test`
  → `database "kipple" does not exist`). Root cause: `10ca00b` replaced the
  `env` block in `apps/api/vitest.config.ts` (which injected
  `DATABASE_URL`/`AUTH_SECRET`/`PUBLIC_URL` into test workers) with just
  `fileParallelism: false`, and turbo only passes env vars to tasks that are
  declared in the task config — so the CI job's `DATABASE_URL` never reached
  the api test workers and they fell back to the default
  `postgres://kipple:kipple@localhost:5432/kipple`, which exists on dev
  machines (masking it) but not in CI (service container only creates
  `kipple_test`). Verified the stripping empirically (undeclared var →
  dropped; declared via task `env` → passed). Fix: declared
  `DATABASE_URL`/`AUTH_SECRET`/`PUBLIC_URL`/`REDIS_URL`/`MIGRATIONS_FOLDER`/
  `SPA_ROOT`/`PORT`/`HOST` in the `test` + `dev` task env in `turbo.json`,
  and restored `testTimeout: 30000` / `hookTimeout: 60000` in the vitest
  config. Verified with a cold repo copy: with CI env the api tests migrate +
  run against `kipple_test` (13 tables); without env they use the local
  `kipple` dev DB. lint/typecheck/test/build all green. Open follow-up: the
  `audit` job (non-blocking, `continue-on-error`) reports 11 vulnerabilities
  — vitest 2.1.9 (critical, UI server file read, patched in 3.2.6), vite
  5.4.21 via vitest (high), `@fastify/static` 8.3.0 (high path traversal +
  moderate, patched in 10.1.1/10.1.2); clearing needs a vitest 3.x +
  `@fastify/static` 10.x bump — done, see next bullet.
- **2026-08-30 (second session)** — Finished the ticket domain API. Fixed the
  red domain test: better-auth signs session tokens (`{random}.{sig}`), so the
  fixture now inserts a credential account (issuer `local:credential`,
  accountId = user id, `hashPassword` from `better-auth/crypto`) and signs the
  contact in for real. Added `GET /api/users` (staff-only list, feeds the
  assignee picker) + tests. Isolation fixes in `routes/tickets.ts`: contact
  users no longer receive internal updates or deleted tickets (list + detail),
  and updates now carry the author's name. Built the agent workspace UI
  (item 7): queue pane with status filters/counts, search + `/` shortcut,
  ticket detail with status/priority/assignee/tags controls, timeline,
  public/internal composer, new-ticket modal, stats tiles, 30s polling.
  Added vitest to `@kipple/web` with unit tests for the queue helpers.
  Verified: lint/typecheck/test all green (29 api, 6 web tests) plus a live
  HTTP smoke (setup → client → contact → ticket → reply, SPA served by the
  API). Committed: API half in `10ca00b`, workspace UI + this doc in `b42b5db`.
- **2026-08-30** — Theme system shipped: token contract (13 tokens), 4 themes
  (console/graphite/slate/blush), `users.theme`/`users.color_mode` +
  `settings.theme` plumbing, `PATCH /api/preferences`, registry↔CSS sync test.
  Blush (pink, both surfaces) added. Started and built the ticket domain
  (plan items 1–4: routes, access scoping, audit, `users.contact_id`,
  migration 0002, domain tests).
- Phase 0 completed across recent sessions: repo scaffold, CI/CD + GHCR,
  Drizzle schema + migrations, better-auth + setup wizard, RBAC, web shell,
  compose for Portainer. Aliases + channel priority locked in PLAN.md.

## Open questions / decisions

- Ticket number source: Postgres sequence (`ticket_number`) — shipped;
  alias = `support+{number}@{domain}` where domain comes from `settings` key
  `email` (fallback `kipple.local` until email settings exist).
- Out-of-scope resource requests return 404 (not 403) for contact users so
  client ids/ticket ids of other clients are not enumerable.
- Contact users can create tickets + public updates on their clients; all
  other mutations are staff-only (requireRole superuser/admin/agent).
- Deleting a client is blocked (409) while it has tickets; ticket delete is
  soft (status `deleted`) to preserve email history.

## How to use this file

1. Read this file at the start of every session.
2. Work the "active plan" table top-down; update statuses as you go.
3. Before committing: add a dated "recent sessions" bullet and adjust the table.
4. If the plan itself changes (scope, direction), update `docs/PLAN.md` too and
   note it here.
