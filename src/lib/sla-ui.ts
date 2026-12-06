import { businessMinutesBetween, type BusinessHours } from '$lib/shared/sla';

// The SLA chip math for the ticket detail (port of the legacy web lib/sla.ts;
// the business-hours stepping is the shared one).

export type SlaState = 'pending' | 'at_risk' | 'breached' | 'met';

export interface SlaLine {
	state: SlaState;
	dueAt: string | null;
	doneAt: string | null;
}

// Business minutes left until a due time, clamped at 0 (null = no due time).
export function slaRemainingMinutes(
	dueAt: string | null,
	businessHours: BusinessHours,
	now: Date = new Date()
): number | null {
	if (!dueAt) return null;
	const remaining = businessMinutesBetween(now, new Date(dueAt), businessHours);
	return Math.max(0, remaining);
}

export function slaStateLabel(state: SlaState): string {
	switch (state) {
		case 'met':
			return 'met';
		case 'at_risk':
			return 'at risk';
		case 'breached':
			return 'breached';
		default:
			return 'open';
	}
}

// Compact business-minutes countdown for the chip ('due' at 0).
export function formatRemainingMinutes(mins: number): string {
	if (mins <= 0) return 'due';
	const days = Math.floor(mins / 1440);
	const hours = Math.floor((mins % 1440) / 60);
	const rest = mins % 60;
	if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
	if (hours > 0) return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
	return `${rest}m`;
}
