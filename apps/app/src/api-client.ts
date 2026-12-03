import type { ColorMode, TicketPriority, TicketStatus } from '@kipple/shared';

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
}

export interface KippleApi {
	me(): Promise<MeResponse | null>;
	tickets(params?: { status?: string }): Promise<TicketRow[]>;
	ticket(id: string): Promise<TicketDetail>;
	addUpdate(id: string, kind: 'public' | 'internal', body: string): Promise<unknown>;
	signIn(email: string, password: string): Promise<unknown>;
	signOut(): Promise<unknown>;
	savePreferences(body: { theme?: string | null; colorMode: ColorMode }): Promise<unknown>;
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
			const status = params?.status;
			return request<TicketRow[]>(
				status ? `/v1/tickets?status=${encodeURIComponent(status)}` : '/v1/tickets'
			);
		},
		ticket: (id) => request<TicketDetail>(`/v1/tickets/${encodeURIComponent(id)}`),
		addUpdate: (id, kind, body) =>
			request(`/v1/tickets/${encodeURIComponent(id)}/updates`, {
				method: 'POST',
				body: JSON.stringify({ kind, body })
			}),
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
