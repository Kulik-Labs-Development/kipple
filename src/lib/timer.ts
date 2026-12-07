import { get, writable, type Writable } from 'svelte/store';

import { api, type TimeEntryRow } from '#lib/api-client';

export interface TimerState {
	entry: TimeEntryRow | null;
	// the running ticket's number (the chip's '#n')
	number: number | null;
}

// The 30s poll (legacy WorkspaceView POLL_MS): queue, detail, bell, and the
// active timer all ride it.
export const POLL_MS = 30_000;

// The agent's one running timer, shared by the topbar chip (layout) and the
// ticket detail's TimePanel. The layout mounts the single poll for staff
// sessions; both surfaces render from the store.
let set: (value: TimerState) => void;
export const activeTimer: Writable<TimerState> = writable<TimerState>(
	{ entry: null, number: null },
	(s) => {
		set = s;
	}
);

export async function refreshActiveTimer(): Promise<TimeEntryRow | null> {
	try {
		const { entry } = await api.activeTime();
		set({ entry, number: entry?.ticketId ? (await api.ticket(entry.ticketId)).number : null });
		return entry;
	} catch {
		set({ entry: null, number: null });
		return null;
	}
}

let mounted = false;
export function startTimerPolling(): () => void {
	if (mounted) return () => {};
	mounted = true;
	void refreshActiveTimer();
	const timer = setInterval(() => void refreshActiveTimer(), POLL_MS);
	return () => {
		mounted = false;
		clearInterval(timer);
	};
}

// The 'T' shortcut: a running timer stops (a no-ticket timer regardless of
// the open ticket, a ticket timer when it is the open one); otherwise start
// one on the open ticket. No running timer + no open ticket = no-op.
export async function toggleTimer(selectedId: string | null): Promise<void> {
	const { entry } = get(activeTimer);
	if (entry) {
		if (!entry.ticketId || entry.ticketId === selectedId) {
			await api.stopTime();
		} else if (selectedId) {
			await api.startTime({ ticketId: selectedId });
		}
		await refreshActiveTimer();
		return;
	}
	if (!selectedId) return;
	await api.startTime({ ticketId: selectedId });
	await refreshActiveTimer();
}
