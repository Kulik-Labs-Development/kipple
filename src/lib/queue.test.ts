import {
	initialsOf,
	overdueCount,
	parseTags,
	queueCounts,
	queueSlaState,
	relativeTime,
	shortDate,
	sortTickets,
	statusLedClass,
	filterQueue,
	type QueueTicket
} from './queue';
import { describe, expect, it } from 'vitest';

function ticket(over: Partial<QueueTicket> & Pick<QueueTicket, 'id' | 'subject'>): QueueTicket {
	return {
		number: 1,
		clientId: 'c1',
		status: 'open',
		priority: 'normal',
		assignedTo: null,
		tags: [],
		createdAt: '2026-12-01T10:00:00.000Z',
		updatedAt: '2026-12-01T10:00:00.000Z',
		...over
	};
}

const ME = 'u-me';
const OTHER = 'u-other';

describe('queue counts (the rail live counts)', () => {
	const tickets: QueueTicket[] = [
		ticket({ id: 't1', subject: 'one', assignedTo: ME, clientId: 'cA' }),
		ticket({ id: 't2', subject: 'two', status: 'pending', assignedTo: OTHER, clientId: 'cA' }),
		ticket({ id: 't3', subject: 'three', status: 'closed', assignedTo: ME, clientId: 'cB' }),
		ticket({ id: 't4', subject: 'four', status: 'hold', assignedTo: ME, clientId: 'cB' })
	];

	it('counts all + per-status (deleted has no rail row)', () => {
		const counts = queueCounts(tickets, ME);
		expect(counts.all).toBe(4);
		expect(counts.byStatus).toMatchObject({
			all: 4,
			open: 1,
			pending: 1,
			hold: 1,
			closed: 1
		});
		expect(counts.byStatus.deleted).toBeUndefined();
	});

	it('"assigned to me" counts active tickets only (legacy queueStats)', () => {
		const counts = queueCounts(tickets, ME);
		expect(counts.mine).toBe(2); // t1 (open) + t4 (hold); closed t3 excluded
	});

	it('counts per client', () => {
		const counts = queueCounts(tickets, ME);
		expect(counts.byClient).toEqual({ cA: 2, cB: 2 });
	});
});

describe('queue filtering (the rail IS the filter + the topbar search)', () => {
	const tickets: QueueTicket[] = [
		ticket({ id: 't1', subject: 'Printer is on fire', assignedTo: ME, clientId: 'cA' }),
		ticket({ id: 't2', subject: 'Server needs patching', status: 'pending', clientId: 'cA' }),
		ticket({ id: 't3', subject: 'Printer ink low', status: 'closed', clientId: 'cB' }),
		ticket({ id: 't4', subject: 'Printer tray jam', status: 'hold', assignedTo: OTHER, clientId: 'cB' })
	];
	const ids = (list: QueueTicket[]) => list.map((t) => t.id);

	it('status rail keeps only that status', () => {
		expect(ids(filterQueue(tickets, { kind: 'status', status: 'hold' }, '', ME))).toEqual(['t4']);
	});

	it('"assigned to me" keeps only the current user', () => {
		expect(ids(filterQueue(tickets, { kind: 'mine' }, '', ME))).toEqual(['t1']);
	});

	it('client rail keeps only that client', () => {
		expect(ids(filterQueue(tickets, { kind: 'client', clientId: 'cB' }, '', ME))).toEqual([
			't3',
			't4'
		]);
	});

	it('the search narrows subject within the rail selection (case-insensitive)', () => {
		expect(ids(filterQueue(tickets, { kind: 'all' }, 'printer', ME))).toEqual([
			't1',
			't3',
			't4'
		]);
		expect(ids(filterQueue(tickets, { kind: 'status', status: 'open' }, 'PRINTER', ME))).toEqual(
			['t1']
		);
	});

	it('the search trims before matching; a blank search matches everything', () => {
		expect(ids(filterQueue(tickets, { kind: 'all' }, '   printer   ', ME))).toEqual([
			't1',
			't3',
			't4'
		]);
		expect(ids(filterQueue(tickets, { kind: 'all' }, '   ', ME))).toHaveLength(4);
	});

	it('"all" + no search is the identity', () => {
		expect(ids(filterQueue(tickets, { kind: 'all' }, '', ME))).toEqual(['t1', 't2', 't3', 't4']);
	});
});

describe('queue sorting (the head sort cycle)', () => {
	const tickets: QueueTicket[] = [
		ticket({
			id: 'a',
			subject: 'a',
			createdAt: '2026-12-03T09:00:00.000Z',
			updatedAt: '2026-12-04T10:00:00.000Z'
		}),
		ticket({
			id: 'b',
			subject: 'b',
			createdAt: '2026-12-01T09:00:00.000Z',
			updatedAt: '2026-12-04T11:00:00.000Z'
		}),
		ticket({
			id: 'c',
			subject: 'c',
			createdAt: '2026-12-02T09:00:00.000Z',
			updatedAt: '2026-12-04T09:00:00.000Z'
		})
	];
	const ids = (list: QueueTicket[]) => list.map((t) => t.id);

	it('recent = last replied, recent to oldest', () => {
		expect(ids(sortTickets(tickets, 'recent'))).toEqual(['b', 'a', 'c']);
	});

	it('oldest = last replied, oldest to recent', () => {
		expect(ids(sortTickets(tickets, 'oldest'))).toEqual(['c', 'a', 'b']);
	});

	it('openedOldest = opened, oldest first', () => {
		expect(ids(sortTickets(tickets, 'openedOldest'))).toEqual(['b', 'c', 'a']);
	});

	it('does not mutate the input', () => {
		const copy = [...tickets];
		sortTickets(tickets, 'recent');
		expect(tickets.map((t) => t.id)).toEqual(copy.map((t) => t.id));
	});
});

describe('queue SLA state (the card sla field)', () => {
	it('breached wins over at_risk on an active ticket', () => {
		expect(
			queueSlaState(
				ticket({
					id: 't',
					subject: 's',
					slaResponseDueAt: '2026-12-04T10:00:00.000Z',
					slaResponseState: 'at_risk',
					slaResolveDueAt: '2026-12-04T10:00:00.000Z',
					slaResolveState: 'breached'
				})
			)
		).toBe('breached');
	});

	it('at_risk wins over pending', () => {
		expect(
			queueSlaState(
				ticket({
					id: 't',
					subject: 's',
					slaResponseDueAt: '2026-12-04T10:00:00.000Z',
					slaResponseState: 'at_risk'
				})
			)
		).toBe('at_risk');
	});

	it('a due line with no breach shows pending', () => {
		expect(
			queueSlaState(
				ticket({
					id: 't',
					subject: 's',
					slaResponseDueAt: '2026-12-04T10:00:00.000Z',
					slaResponseState: 'pending'
				})
			)
		).toBe('pending');
	});

	it('closed tickets show no state (even a breached line)', () => {
		expect(
			queueSlaState(
				ticket({
					id: 't',
					subject: 's',
					status: 'closed',
					slaResolveDueAt: '2026-12-04T10:00:00.000Z',
					slaResolveState: 'breached'
				})
			)
		).toBeNull();
	});

	it('no due times → no state', () => {
		expect(queueSlaState(ticket({ id: 't', subject: 's' }))).toBeNull();
	});
});

describe('overdue (the queue head badge)', () => {
	it('counts active tickets on a breached SLA line', () => {
		const tickets: QueueTicket[] = [
			ticket({
				id: 'a',
				subject: 'a',
				slaResolveDueAt: 'x',
				slaResolveState: 'breached'
			}),
			ticket({
				id: 'b',
				subject: 'b',
				status: 'closed',
				slaResolveDueAt: 'x',
				slaResolveState: 'breached'
			}),
			ticket({ id: 'c', subject: 'c' })
		];
		expect(overdueCount(tickets)).toBe(1);
	});
});

describe('display helpers', () => {
	const now = new Date('2026-12-04T12:00:00.000Z');

	it('relativeTime: now / minutes / hours / days / date', () => {
		expect(relativeTime('2026-12-04T11:59:00.000Z', now)).toBe('now');
		expect(relativeTime('2026-12-04T11:55:00.000Z', now)).toBe('5m');
		expect(relativeTime('2026-12-04T09:00:00.000Z', now)).toBe('3h');
		expect(relativeTime('2026-11-22T12:00:00.000Z', now)).toBe('12d');
		expect(relativeTime('2026-10-01T12:00:00.000Z', now)).toBe('2026-10-01');
	});

	it('shortDate is MM-DD (local)', () => {
		expect(shortDate('2026-12-04T12:00:00.000Z')).toMatch(/^\d{2}-\d{2}$/);
	});

	it('statusLedClass maps each status to a token class', () => {
		expect(statusLedClass('open')).toBe('led-open');
		expect(statusLedClass('pending')).toBe('led-pending');
		expect(statusLedClass('hold')).toBe('led-hold');
		expect(statusLedClass('closed')).toBe('led-closed');
		expect(statusLedClass('deleted')).toBe('led-deleted');
		expect(statusLedClass('mystery')).toBe('led-unknown');
	});

	it('parseTags trims, lowercases, dedupes, caps at 20', () => {
		expect(parseTags(' A, b, a ,,B ')).toEqual(['a', 'b']);
		expect(parseTags('')).toEqual([]);
		expect(parseTags(Array.from({ length: 25 }, (_, i) => `t${i}`).join(','))).toHaveLength(20);
	});

	it('initialsOf takes the first letters of up to two parts', () => {
		expect(initialsOf('Max Kulik')).toBe('MK');
		expect(initialsOf('Mx')).toBe('M');
		expect(initialsOf('')).toBe('?');
	});
});
