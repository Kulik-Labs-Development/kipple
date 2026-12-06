import type { TicketPriority } from '$lib/shared';
import { writable, type Writable } from 'svelte/store';

// Queue frame helpers — the port of the legacy web queue/tickets library
// to the SvelteKit shell. Pure functions (unit-tested in queue.test.ts);
// the search store is the single source of truth for the topbar input,
// which lives in the layout while the filter runs in the queue view.

export const TICKET_STATUSES = ['open', 'pending', 'hold', 'closed'] as const;

export const TICKET_PRIORITIES: TicketPriority[] = ['low', 'normal', 'high', 'urgent'];

export const PRESENCE_VALUES = ['online', 'away', 'busy', 'offline'] as const;
export type Presence = (typeof PRESENCE_VALUES)[number];

/**
 * The active queue rail entry (legacy Swiss layout). The rail is the
 * filter: one selection at a time — all, a status, the current user's
 * queue, or a client.
 */
export type RailSel =
	| { kind: 'all' }
	| { kind: 'status'; status: (typeof TICKET_STATUSES)[number] }
	| { kind: 'mine' }
	| { kind: 'client'; clientId: string };

export type SortMode = 'recent' | 'oldest' | 'openedOldest';
export const SORT_ORDER: SortMode[] = ['recent', 'oldest', 'openedOldest'];
export const SORT_LABEL: Record<SortMode, string> = {
	recent: 'last replied — recent to oldest',
	oldest: 'last replied — oldest to recent',
	openedOldest: 'opened — oldest first'
};

// The minimum row the queue frame renders. A superset of the API
// TicketRow: the SLA fields are staff-only (stripped from contact
// responses), so they stay optional.
export interface QueueTicket {
	id: string;
	number: number;
	clientId: string;
	subject: string;
	status: string;
	priority: string;
	assignedTo: string | null;
	tags: string[];
	createdAt: string;
	updatedAt: string;
	slaResponseDueAt?: string | null;
	slaResolveDueAt?: string | null;
	slaResponseState?: string | null;
	slaResolveState?: string | null;
}

export function isActiveTicket(status: string): boolean {
	return status === 'open' || status === 'pending' || status === 'hold';
}

export function statusLedClass(status: string): string {
	switch (status) {
		case 'open':
			return 'led-open';
		case 'pending':
			return 'led-pending';
		case 'hold':
			return 'led-hold';
		case 'closed':
			return 'led-closed';
		case 'deleted':
			return 'led-deleted';
		default:
			return 'led-unknown';
	}
}

export interface QueueCounts {
	all: number;
	byStatus: Record<string, number>;
	mine: number;
	byClient: Record<string, number>;
}

// The rail's LIVE counts, derived from the (scope-filtered) list the
// API returned — the /v1 surface has no count endpoint, so the frame
// counts the rows it has (legacy parity; the list is capped at the
// API's own 200-row limit).
export function queueCounts(tickets: QueueTicket[], userId: string): QueueCounts {
	const byStatus: Record<string, number> = { all: tickets.length };
	for (const status of TICKET_STATUSES) byStatus[status] = 0;
	let mine = 0;
	const byClient: Record<string, number> = {};
	for (const ticket of tickets) {
		if (ticket.status in byStatus) byStatus[ticket.status] += 1;
		// the "assigned to me" row counts active tickets only (legacy
		// queueStats.assignedToMe)
		if (isActiveTicket(ticket.status) && ticket.assignedTo === userId) mine += 1;
		byClient[ticket.clientId] = (byClient[ticket.clientId] ?? 0) + 1;
	}
	return { all: tickets.length, byStatus, mine, byClient };
}

// The rail IS the filter — one selection at a time. The topbar search
// narrows subject within it (legacy behavior: client-side, no extra
// requests).
export function filterQueue(
	tickets: QueueTicket[],
	rail: RailSel,
	search: string,
	userId: string
): QueueTicket[] {
	const query = search.trim().toLowerCase();
	return tickets.filter((ticket) => {
		if (rail.kind === 'status' && ticket.status !== rail.status) return false;
		if (rail.kind === 'mine' && ticket.assignedTo !== userId) return false;
		if (rail.kind === 'client' && ticket.clientId !== rail.clientId) return false;
		if (query && !ticket.subject.toLowerCase().includes(query)) return false;
		return true;
	});
}

export function sortTickets(tickets: QueueTicket[], sort: SortMode): QueueTicket[] {
	const list = [...tickets];
	const byUpdated = (a: QueueTicket, b: QueueTicket, dir: 1 | -1) =>
		dir * (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime());
	if (sort === 'recent') list.sort((a, b) => byUpdated(a, b, -1));
	else if (sort === 'oldest') list.sort((a, b) => byUpdated(a, b, 1));
	else list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
	return list;
}

export type QueueSlaState = 'pending' | 'at_risk' | 'breached';

// The state worth alarming on in the queue: breached > at_risk > open,
// ignoring lines without a due time. Closed/deleted tickets show
// nothing (port of the legacy queueSlaState).
export function queueSlaState(ticket: QueueTicket): QueueSlaState | null {
	if (!isActiveTicket(ticket.status)) return null;
	const lines = [
		ticket.slaResponseDueAt ? ticket.slaResponseState : null,
		ticket.slaResolveDueAt ? ticket.slaResolveState : null
	].filter((state): state is string => Boolean(state));
	if (lines.includes('breached')) return 'breached';
	if (lines.includes('at_risk')) return 'at_risk';
	return lines.length > 0 ? 'pending' : null;
}

// Overdue tickets within a set (queue head badge): active tickets on
// a breached SLA line.
export function overdueCount(tickets: QueueTicket[]): number {
	return tickets.filter(
		(t) =>
			isActiveTicket(t.status) &&
			(t.slaResponseState === 'breached' || t.slaResolveState === 'breached')
	).length;
}

// Relative age (legacy relativeTime): now / 5m / 3h / 12d / 2026-12-04.
export function relativeTime(iso: string, now: Date = new Date()): string {
	const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
	const mins = Math.floor(diff / 60_000);
	if (mins < 1) return 'now';
	if (mins < 60) return `${mins}m`;
	const hours = Math.floor(mins / 60);
	if (hours < 24) return `${hours}h`;
	const days = Math.floor(hours / 24);
	if (days < 30) return `${days}d`;
	return new Date(iso).toISOString().slice(0, 10);
}

// Compact created date for list rows (MM-DD, local); the full stamp
// lives on the ticket detail.
export function shortDate(iso: string): string {
	const d = new Date(iso);
	const p = (n: number) => String(n).padStart(2, '0');
	return `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Comma-separated tag input → deduped, lowercased list (legacy
// parseTags; the API caps tags at 20).
export function parseTags(input: string): string[] {
	const seen = new Set<string>();
	const tags: string[] = [];
	for (const raw of input.split(',')) {
		const tag = raw.trim().toLowerCase();
		if (tag && !seen.has(tag)) {
			seen.add(tag);
			tags.push(tag);
		}
	}
	return tags.slice(0, 20);
}

// Avatar chip fallback (legacy initials: first letters of up to two
// name parts, uppercased).
export function initialsOf(name: string): string {
	return (
		name
			.split(/\s+/)
			.filter(Boolean)
			.map((part) => part[0])
			.slice(0, 2)
			.join('')
			.toUpperCase() || '?'
	);
}

// The rail selection from the URL query string (deep links + refresh
// survive; the queue page and the slide-over page share the parse).
export function parseRail(params: URLSearchParams): RailSel {
	const status = params.get('status');
	if (status && (TICKET_STATUSES as readonly string[]).includes(status)) {
		return { kind: 'status', status: status as (typeof TICKET_STATUSES)[number] };
	}
	const clientId = params.get('client');
	if (clientId) return { kind: 'client', clientId };
	if (params.get('mine') === '1') return { kind: 'mine' };
	return { kind: 'all' };
}

// Shared by the topbar input (layout) and the queue view (page).
export const search: Writable<string> = writable('');

// The ticket the queue has selected (driven by the URL in the layout —
// /tickets/:id). Settings surfaces that preview or test against the
// selected ticket (automation templates + rule tests) read it from here,
// mirroring the legacy WorkspaceView selectedId prop drill-down.
export const selectedTicket: Writable<string | null> = writable(null);
