import type { ColorMode, TicketPriority, TicketStatus } from '$lib/shared';

// The one API client for the /v1 surface. Page loads (SSR) and browser code
// call the same functions (the dogfood rule: no special UI endpoint).
// Server-side, pass a Kit `event.fetch`-shaped fetcher — it already carries
// the incoming request's cookies; browser code uses the global fetch.

export class ApiError extends Error {
	status: number;
	payload: unknown;

	constructor(status: number, payload: unknown) {
		super(status === 401 ? 'not signed in' : `request failed (${status})`);
		this.status = status;
		this.payload = payload;
	}
}

export type Fetcher = (path: string, init?: RequestInit) => Promise<Response>;

export interface SessionUser {
	id: string;
	name: string;
	email: string;
	role: string;
	image: string | null;
	mfaRequired: boolean;
	presence: string | null;
}

export interface MeResponse {
	user: SessionUser;
	sessionId: string;
	instanceTheme: string;
	agentDefaultTheme: string;
	instanceName: string | null;
	ssoEnabled: boolean;
	contactId: string | null;
	primaryClient: { id: string; name: string; domain: string | null } | null;
	preferences: { theme: string | null; colorMode: ColorMode };
}

export interface TicketRow {
	id: string;
	number: number;
	clientId: string;
	subject: string;
	status: TicketStatus;
	priority: TicketPriority;
	assignedTo: string | null;
	tags: string[];
	createdAt: string;
	updatedAt: string;
	// staff-only view fields (the API strips them from contact responses);
	// optional so the same interface types both surfaces
	alias?: string | null;
	holdOn?: string | null;
	slaPolicyId?: string | null;
	slaResponseDueAt?: string | null;
	slaResolveDueAt?: string | null;
	slaResponseState?: string | null;
	slaResolveState?: string | null;
	slaResponseAt?: string | null;
	slaResolvedAt?: string | null;
}

export interface ClientRow {
	id: string;
	name: string;
	domain: string | null;
}

export interface StaffRow {
	id: string;
	name: string;
	email: string;
	role: string;
	presence: string | null;
	clientId: string | null;
	clientName: string | null;
}

export interface NotificationRow {
	id: string;
	userId: string;
	event: string;
	ticketId: string | null;
	message: string;
	read: boolean;
	createdAt: string;
}

export interface AttachmentView {
	id: string;
	filename: string;
	size: number;
	mime: string;
	createdAt: string;
}

export interface UpdateView {
	id: string;
	authorId: string;
	authorName: string | null;
	authorImage: string | null;
	kind: 'public' | 'internal';
	body: string;
	createdAt: string;
	attachments: AttachmentView[];
}

export interface TicketDetail extends TicketRow {
	clientName: string | null;
	assignedName: string | null;
	updates: UpdateView[];
	// hold row fields (staff GET /v1/tickets/:id returns the raw row + the
	// computed auto-close stamp; the contact view strips the SLA/hold state)
	holdSince?: string | null;
	holdAutoCloseAt?: string | null;
}

// The staff PATCH body (legacy TicketPatch): status, priority, assignee,
// tags, the per-ticket SLA policy override, and the hold waiting-on side.
export interface TicketPatch {
	status?: string;
	priority?: string;
	assignedTo?: string | null;
	tags?: string[];
	slaPolicyId?: string | null;
	holdOn?: string | null;
}

export interface TimeEntryRow {
	id: string;
	ticketId: string;
	agentId: string;
	agentName: string | null;
	clientId: string;
	startedAt: string;
	durationS: number | null;
	billable: boolean;
	note: string;
}

export interface TimeFilters {
	ticketId?: string;
	clientId?: string;
	agentId?: string;
	billable?: boolean;
	running?: boolean;
	completed?: boolean;
}

// SLA config (the /v1/sla/config shape; the policy list carries the
// per-priority business-minute targets).
export interface SlaPolicy {
	id: string;
	name: string;
	isDefault: boolean;
	targets: {
		responseMinutes: Record<'low' | 'normal' | 'high' | 'urgent', number>;
		resolveMinutes: Record<'low' | 'normal' | 'high' | 'urgent', number>;
	};
}

export interface SlaConfig {
	enabled: boolean;
	businessHours: {
		timezone: string;
		windows: { day: number; start: string; end: string }[];
	};
	policies: SlaPolicy[];
}

export interface KippleApi {
	me(): Promise<MeResponse | null>;
	// Query params mirror the /v1/tickets list filters (AND-combined
	// server-side); empty values are omitted from the query string.
	tickets(params?: {
		status?: string;
		priority?: string;
		clientId?: string;
		assignedTo?: string;
		q?: string;
	}): Promise<TicketRow[]>;
	ticket(id: string): Promise<TicketDetail>;
	addUpdate(id: string, kind: 'public' | 'internal', body: string, uploadIds?: string[]): Promise<unknown>;
	deleteTicket(id: string): Promise<unknown>;
	patchTicket(id: string, patch: TicketPatch): Promise<unknown>;
	listTime(filters?: TimeFilters): Promise<TimeEntryRow[]>;
	activeTime(): Promise<{ entry: TimeEntryRow | null }>;
	startTime(body: { ticketId: string; billable?: boolean; note?: string }): Promise<TimeEntryRow>;
	stopTime(): Promise<unknown>;
	addTimeEntry(body: {
		ticketId: string;
		startedAt: string;
		durationS: number;
		billable?: boolean;
		note?: string;
	}): Promise<TimeEntryRow>;
	patchTime(
		id: string,
		body: { startedAt?: string; durationS?: number; billable?: boolean; note?: string }
	): Promise<TimeEntryRow>;
	deleteTime(id: string): Promise<unknown>;
	clients(): Promise<ClientRow[]>;
	staff(): Promise<StaffRow[]>;
	notificationCount(): Promise<{ unread: number }>;
	listNotifications(limit?: number): Promise<NotificationRow[]>;
	markNotificationsRead(body: {
		ids?: string[];
		all?: boolean;
	}): Promise<{ updated: number; unread: number }>;
	createTicket(body: {
		clientId: string;
		subject: string;
		priority?: TicketPriority;
		tags?: string[];
		body?: string;
	}): Promise<TicketRow>;
	setPresence(presence: string): Promise<{ presence: string }>;
	slaConfig(): Promise<SlaConfig>;
	signIn(email: string, password: string): Promise<unknown>;
	signOut(): Promise<unknown>;
	// theme and colorMode are each optional (the API requires at least one)
	savePreferences(body: {
		theme?: string | null;
		colorMode?: ColorMode;
	}): Promise<unknown>;
}

export function makeApi(fetcher: Fetcher): KippleApi {
	async function request<T>(path: string, init?: RequestInit): Promise<T> {
		const headers = new Headers(init?.headers);
		if (init?.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
		const res = await fetcher(path, { ...init, headers });
		if (res.status === 204) return undefined as T;
		const text = await res.text();
		let data: unknown;
		try {
			data = text ? JSON.parse(text) : null;
		} catch {
			data = text;
		}
		if (!res.ok) throw new ApiError(res.status, data);
		return data as T;
	}

	return {
		me: async () => {
			try {
				return await request<MeResponse>('/v1/me');
			} catch (error) {
				if (error instanceof ApiError && (error.status === 401 || error.status === 403))
					return null;
				throw error;
			}
		},
		tickets: (params) => {
			const query = new URLSearchParams();
			if (params?.status) query.set('status', params.status);
			if (params?.priority) query.set('priority', params.priority);
			if (params?.clientId) query.set('clientId', params.clientId);
			if (params?.assignedTo) query.set('assignedTo', params.assignedTo);
			if (params?.q) query.set('q', params.q);
			const qs = query.toString();
			return request<TicketRow[]>(qs ? `/v1/tickets?${qs}` : '/v1/tickets');
		},
		ticket: (id) => request<TicketDetail>(`/v1/tickets/${encodeURIComponent(id)}`),
		clients: () => request<ClientRow[]>('/v1/clients'),
		staff: () => request<StaffRow[]>('/v1/users'),
		notificationCount: () => request<{ unread: number }>('/v1/notifications/count'),
		listNotifications: (limit) =>
			request<NotificationRow[]>(
				limit ? `/v1/notifications?limit=${limit}` : '/v1/notifications'
			),
		markNotificationsRead: (body) =>
			request<{ updated: number; unread: number }>('/v1/notifications/read', {
				method: 'POST',
				body: JSON.stringify(body)
			}),
		createTicket: (body) =>
			request<TicketRow>('/v1/tickets', {
				method: 'POST',
				body: JSON.stringify(body)
			}),
		setPresence: (presence) =>
			request<{ presence: string }>('/v1/me/presence', {
				method: 'PATCH',
				body: JSON.stringify({ presence })
			}),
		slaConfig: () => request<SlaConfig>('/v1/sla/config'),
		addUpdate: (id, kind, body, uploadIds) =>
			request(`/v1/tickets/${encodeURIComponent(id)}/updates`, {
				method: 'POST',
				body: JSON.stringify({ kind, body, ...(uploadIds && uploadIds.length > 0 ? { uploadIds } : {}) })
			}),
		patchTicket: (id, patch) =>
			request(`/v1/tickets/${encodeURIComponent(id)}`, {
				method: 'PATCH',
				body: JSON.stringify(patch)
			}),
		deleteTicket: (id) =>
		request(`/v1/tickets/${encodeURIComponent(id)}`, { method: 'DELETE' }),
	listTime: (filters) => {
			const params = new URLSearchParams();
			for (const [key, value] of Object.entries(filters ?? {})) {
				if (value !== undefined) params.set(key, String(value));
			}
			const qs = params.toString();
			return request<TimeEntryRow[]>(qs ? `/v1/time?${qs}` : '/v1/time');
		},
		activeTime: () => request<{ entry: TimeEntryRow | null }>('/v1/time/active'),
		startTime: (body) =>
			request<TimeEntryRow>('/v1/time/start', {
				method: 'POST',
				body: JSON.stringify(body)
			}),
		stopTime: () => request('/v1/time/stop', { method: 'POST' }),
		addTimeEntry: (body) =>
			request<TimeEntryRow>('/v1/time/entries', {
				method: 'POST',
				body: JSON.stringify(body)
			}),
		patchTime: (id, body) =>
			request<TimeEntryRow>(`/v1/time/${encodeURIComponent(id)}`, {
				method: 'PATCH',
				body: JSON.stringify(body)
			}),
		deleteTime: (id) => request(`/v1/time/${encodeURIComponent(id)}`, { method: 'DELETE' }),
		signIn: (email, password) =>
			request('/v1/auth/sign-in/email', {
				method: 'POST',
				body: JSON.stringify({ email, password, callbackURL: '/' })
			}),
		signOut: () => request('/v1/auth/sign-out', { method: 'POST' }),
		savePreferences: (body) =>
			request('/v1/preferences', {
				method: 'PATCH',
				body: JSON.stringify(body)
			})
	};
}

// Browser-side default (pages, components). SSR loads build their own with
// event.fetch.
export const api = makeApi((path, init) => fetch(path, init));
