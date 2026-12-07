import type { ClientRow, MeResponse, StaffRow, TicketRow } from '#lib/api-client';

// The root layout data (tweaks #1): the queue home moved into the sidebar
// tab, so the queue load (tickets/clients/staff + the SLA flag) lives at
// the layout level and every staff route shares it. The tickets/[id] page
// adds ticket + slaConfig (composed by $types).
export interface PageData {
	me: MeResponse | null;
	setupRequired: boolean;
	tickets: TicketRow[];
	clients: ClientRow[];
	staff: StaffRow[];
	slaEnabled: boolean;
}
