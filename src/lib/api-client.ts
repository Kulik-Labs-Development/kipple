import type { ColorMode, TicketPriority, TicketStatus } from '#lib/shared';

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
	emailVerified: boolean;
	role: string;
	presence: string;
	authSource: string;
	image: string | null;
	phone?: string | null;
	address?: string | null;
	office?: string | null;
	// MFA on first login (issue #32): true until the invited account enrolls
	// a TOTP device; the API blocks everything but setup + /v1/me.
	mfaRequired: boolean;
	// Self-service magic-link login (issue #98): off by default, per account.
	magicLinkEnabled: boolean;
}

export interface MeResponse {
	user: SessionUser;
	sessionId: string;
	instanceTheme: string;
	agentDefaultTheme: string;
	instanceName: string | null;
	ssoEnabled: boolean;
	contactId: string | null;
	primaryClient: {
		id: string;
		name: string;
		domain: string | null;
		branding: ClientBranding | null;
	} | null;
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

export interface ClientBranding {
	themeId?: string;
	accent?: string;
	logoUrl?: string;
}

export interface ClientRow {
	id: string;
	name: string;
	domain: string | null;
	branding: ClientBranding | null;
	selfRegDomains: string[] | null;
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
	ticketId: string | null;
	agentId: string;
	agentName: string | null;
	clientId: string | null;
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
	noTicket?: boolean;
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

// --- settings (R-02) — profile + superuser panel types ------------------

export interface InviteRow {
	id: string;
	email: string;
	role: string;
	createdAt: string;
	expiresAt: string;
}

export interface ProfileRow {
	name: string;
	email: string;
	phone: string | null;
	address: string | null;
	office: string | null;
	image: string | null;
}

export interface InstanceDefaultsView {
	agentTheme: string | null;
	portalTheme: string | null;
}

export interface UploadSettingsView {
	maxMb: number;
	allowedMimes: string[];
}

export interface HoldSettingsView {
	autoCloseDays: number | null;
	warnDays: number | null;
}

export interface SlaPolicyInput {
	name: string;
	isDefault?: boolean;
	targets: SlaPolicy['targets'];
}

export interface EmailTemplate {
	id: string;
	key: string;
	name: string;
	subject: string;
	body: string;
	enabled: boolean;
}

export interface EmailTemplateInput {
	key: string;
	name: string;
	subject?: string;
	body?: string;
	enabled?: boolean;
}

// Outbound mail settings (superuser panel). The API answers with masked
// credentials (hasAuth/hasSecret flags only); a blank password/clientSecret
// on save means "keep the stored value" when the identity (username /
// client+tenant) is unchanged.
export interface EmailSettingsView {
	configured: boolean;
	domain: string;
	provider: 'smtp' | 'm365' | null;
	smtp: {
		host: string;
		port: number;
		secure: boolean;
		startTls: boolean;
		from: string;
		fromName: string;
		hasAuth: boolean;
	} | null;
	m365: {
		tenantId: string;
		clientId: string;
		senderAddress: string;
		mode: 'graph' | 'smtp';
		hasSecret: boolean;
	} | null;
}

export interface EmailSettingsInput {
	domain?: string;
	provider?: 'smtp' | 'm365';
	smtp?: {
		host: string;
		port?: number;
		secure?: boolean;
		startTls?: boolean;
		from: string;
		fromName?: string;
		auth?: { username: string; password?: string } | null;
	} | null;
	m365?: {
		tenantId: string;
		clientId: string;
		clientSecret?: string;
		senderAddress: string;
		mode: 'graph' | 'smtp';
	} | null;
}

export interface ProviderStatusView {
	ok: boolean;
	detail: string;
}

export interface RuleMatch {
	event: string;
	status?: string;
	fromStatus?: string;
	priority?: string;
	clientId?: string;
	tags?: string[];
	staffOnly?: boolean;
}

export type RuleAction =
	| { type: 'send_template'; templateKey: string }
	| { type: 'assign'; userId: string }
	| { type: 'add_tag'; tags: string[] }
	| { type: 'set_status'; status: string }
	| { type: 'webhook'; url: string; secret?: string };

export interface RuleRow {
	id: string;
	name: string;
	enabled: boolean;
	match: RuleMatch;
	action: RuleAction;
	createdAt: string;
	updatedAt: string;
}

export interface RuleInput {
	name: string;
	enabled?: boolean;
	match: RuleMatch;
	action: RuleAction;
}

export interface RuleTestMatch {
	ruleId: string;
	name: string;
	enabled: boolean;
	matches: boolean;
	match: RuleMatch;
	action: RuleAction;
}

export interface ApiKeyRow {
	id: string;
	name: string;
	prefix: string;
	scopes: string[];
	createdAt: string;
	lastUsedAt: string | null;
	expiresAt: string | null;
	revokedAt: string | null;
}

export const API_KEY_SCOPES = [
	'tickets:read',
	'tickets:write',
	'clients:read',
	'clients:write',
	'contacts:read',
	'contacts:write',
	'time:read',
	'time:write'
] as const;

export interface WebhookView {
	id: string;
	url: string;
	events: string[];
	enabled: boolean;
	hasSecret: boolean;
	lastStatus: string | null;
	lastError: string | null;
	lastDeliveredAt: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface WebhookDeliveryView {
	id: string;
	webhookId: string;
	event: string;
	ticketId: string | null;
	payloadPreview: string;
	status: 'queued' | 'sent' | 'failed';
	error: string | null;
	attempts: number;
	nextTryAt: string | null;
	sentAt: string | null;
	createdAt: string;
}

export interface InboundSourceView {
	source: string;
	enabled: boolean;
	url: string | null;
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
	startTime(body: {
		ticketId?: string | null;
		clientId?: string | null;
		billable?: boolean;
		note?: string;
	}): Promise<TimeEntryRow>;
	stopTime(): Promise<unknown>;
	addTimeEntry(body: {
		ticketId?: string | null;
		clientId?: string | null;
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
	// --- settings (R-02): profile -------------------------------------------
	patchProfile(body: {
		name?: string;
		email?: string;
		phone?: string | null;
		address?: string | null;
		office?: string | null;
	}): Promise<{ profile: ProfileRow }>;
	changePassword(body: {
		currentPassword: string;
		newPassword: string;
	}): Promise<{ success: boolean }>;
	uploadAvatar(file: File): Promise<{ image: string }>;
	deleteAvatar(): Promise<{ image: null }>;
	setMagicLink(enabled: boolean): Promise<{ enabled: boolean }>;
requestMagicLink(email: string, callbackURL?: string): Promise<{ status: boolean }>;
portalBranding(email: string): Promise<{
clientName: string | null;
logoUrl: string | null;
selfRegister: boolean
}>;
selfRegister(email: string, name: string): Promise<{ status: boolean }>;
setupStatus(): Promise<{ setupRequired: boolean }>;
setup(body: {
instanceName: string;
ownerName: string;
ownerEmail: string;
password: string
}): Promise<unknown>;
	// --- settings (R-02): instance -------------------------------------------
	instanceDefaults(): Promise<InstanceDefaultsView>;
	patchInstanceDefaults(body: {
		agentTheme?: string | null;
		portalTheme?: string | null;
	}): Promise<InstanceDefaultsView>;
	uploadSettings(): Promise<UploadSettingsView>;
	patchUploadSettings(body: { maxMb?: number; allowedMimes?: string[] }): Promise<UploadSettingsView>;
	holdSettings(): Promise<HoldSettingsView>;
	patchHoldSettings(body: {
		autoCloseDays?: number | null;
		warnDays?: number | null;
	}): Promise<HoldSettingsView>;
	// --- settings (R-02): staff + invites ------------------------------------
	createUser(input: {
		name: string;
		email: string;
		password: string;
		role?: 'admin' | 'agent';
	}): Promise<{ id: string; name: string; email: string; role: string }>;
	deleteUser(id: string): Promise<{ id: string; deleted: boolean }>;
	assignUserClient(
		id: string,
		clientId: string | null
	): Promise<{ id: string; clientId: string | null }>;
	setUserRole(id: string, role: string): Promise<{ id: string; role: string }>;
	instanceInvites(): Promise<{ enabled: boolean }>;
	setInstanceInvites(body: { enabled: boolean }): Promise<{ enabled: boolean }>;
	createInvite(body: { email: string; role?: 'admin' | 'agent' }): Promise<InviteRow>;
	listInvites(): Promise<InviteRow[]>;
	revokeInvite(id: string): Promise<void>;
	inviteStatus: (token: string) => Promise<{ email: string; role: string; expiresAt: string }>;
	acceptInvite: (body: { token: string; name: string; password: string }) => Promise<{ id: string; email: string; role: string; mfaRequired: boolean }>;
	enableTwoFactor: (password: string) => Promise<{ method: string; totpURI?: string; backupCodes?: string[] }>;
	verifyTwoFactor: (code: string) => Promise<{ token: string }>;
	// --- settings (R-02): SLA --------------------------------------------------
	slaSetEnabled(enabled: boolean): Promise<{ enabled: boolean }>;
	slaSetBusinessHours(
		businessHours: SlaConfig['businessHours']
	): Promise<SlaConfig['businessHours']>;
	slaCreatePolicy(body: SlaPolicyInput): Promise<SlaPolicy>;
	slaPatchPolicy(id: string, body: Partial<SlaPolicyInput>): Promise<SlaPolicy>;
	slaDeletePolicy(id: string): Promise<void>;
	// --- settings (R-02): email + templates ------------------------------------
	listTemplates(): Promise<EmailTemplate[]>;
	createTemplate(body: EmailTemplateInput): Promise<EmailTemplate>;
	patchTemplate(key: string, body: Partial<EmailTemplateInput>): Promise<EmailTemplate>;
	deleteTemplate(key: string): Promise<void>;
	previewTemplate(
		key: string,
		ticketId?: string | null
	): Promise<{ subject: string; body: string }>;
	emailSettings(): Promise<EmailSettingsView>;
	saveEmailSettings(body: EmailSettingsInput): Promise<EmailSettingsView>;
	testEmailConnection(body: EmailSettingsInput): Promise<ProviderStatusView>;
	outboxProvider(): Promise<{ configured: boolean; status: ProviderStatusView }>;
	outboxTestSend(to: string): Promise<{ id: string; status: string }>;
	// --- settings (R-02): automation --------------------------------------------
	listRules(): Promise<RuleRow[]>;
	createRule(body: RuleInput): Promise<RuleRow>;
	patchRule(id: string, body: Partial<RuleInput>): Promise<RuleRow>;
	deleteRule(id: string): Promise<void>;
	testRules(body: {
		ticketId: string;
		event: string;
		fromStatus?: string;
		actorRole?: string;
	}): Promise<{ ticketId: string; event: string; matches: RuleTestMatch[] }>;
	// --- settings (R-02): api keys ------------------------------------------------
	listApiKeys(): Promise<ApiKeyRow[]>;
	createApiKey(body: {
		name: string;
		scopes: string[];
		expiresAt?: string | null;
	}): Promise<ApiKeyRow & { key: string }>;
	revokeApiKey(id: string): Promise<ApiKeyRow>;
	// --- settings (R-02): webhooks + inbound ----------------------------------------
	listWebhooks(): Promise<WebhookView[]>;
	createWebhook(body: { url: string; events: string[]; enabled?: boolean }): Promise<WebhookView>;
	patchWebhook(
		id: string,
		body: { url?: string; events?: string[]; enabled?: boolean }
	): Promise<WebhookView>;
	deleteWebhook(id: string): Promise<void>;
	testWebhook(id: string): Promise<{ id: string; status: string }>;
	listWebhookDeliveries(opts?: {
		webhookId?: string;
		status?: string;
		limit?: number;
	}): Promise<WebhookDeliveryView[]>;
	retryWebhookDelivery(id: string): Promise<WebhookDeliveryView>;
	inboundWebhooks(): Promise<{ defaultClientId: string | null; sources: InboundSourceView[] }>;
	setInboundDefaultClient(clientId: string | null): Promise<{ defaultClientId: string | null }>;
	patchInboundSource(
		source: string,
		body: { enabled?: boolean; rotate?: boolean }
	): Promise<InboundSourceView>;
	// --- settings (R-02): clients -----------------------------------------------------
	createClient(body: { name: string; domain?: string; branding?: ClientBranding }): Promise<ClientRow>;
	updateClient(
		id: string,
		body: { branding?: ClientBranding | null; selfRegDomains?: string[] | null }
	): Promise<ClientRow>;
	uploadClientLogo(id: string, file: File): Promise<{ logoUrl: string }>;
	deleteClientLogo(id: string): Promise<{ logoUrl: null }>;
}

export function makeApi(fetcher: Fetcher): KippleApi {
	async function request<T>(path: string, init?: RequestInit): Promise<T> {
		const headers = new Headers(init?.headers);
		// FormData supplies its own content-type (with the multipart boundary);
	// a JSON content-type on a FormData body breaks the multipart encoding.
	const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
	if (init?.body && !isFormData && !headers.has('content-type'))
		headers.set('content-type', 'application/json');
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
requestMagicLink: (email, callbackURL) =>
request('/v1/auth/sign-in/magic-link', {
method: 'POST',
body: JSON.stringify({ email, callbackURL: callbackURL ?? '/' })
}),
portalBranding: (email) =>
request('/v1/portal/branding', {
method: 'POST',
body: JSON.stringify({ email })
}),
selfRegister: (email, name) =>
request('/v1/portal/self-register', {
method: 'POST',
body: JSON.stringify({ email, name })
}),
setupStatus: () => request('/v1/setup/status'),
setup: (body) =>
request('/v1/setup', { method: 'POST', body: JSON.stringify(body) }),
	patchProfile: (body) =>
		request('/v1/me/profile', {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	changePassword: (body) =>
		request('/v1/auth/change-password', {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	uploadAvatar: (file) => {
		const form = new FormData();
		form.append('file', file);
		return request('/v1/me/avatar', { method: 'POST', body: form });
	},
	deleteAvatar: () => request('/v1/me/avatar', { method: 'DELETE' }),
	setMagicLink: (enabled) =>
		request('/v1/me/magic-link', {
			method: 'POST',
			body: JSON.stringify({ enabled })
		}),
	instanceDefaults: () => request('/v1/instance/defaults'),
	patchInstanceDefaults: (body) =>
		request('/v1/instance/defaults', {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	uploadSettings: () => request('/v1/instance/uploads'),
	patchUploadSettings: (body) =>
		request('/v1/instance/uploads', {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	holdSettings: () => request('/v1/holds'),
	patchHoldSettings: (body) =>
		request('/v1/holds', {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	createUser: (input) =>
		request('/v1/users', { method: 'POST', body: JSON.stringify(input) }),
	deleteUser: (id) =>
		request(`/v1/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
	assignUserClient: (id, clientId) =>
		request(`/v1/users/${encodeURIComponent(id)}`, {
			method: 'PATCH',
			body: JSON.stringify({ clientId })
		}),
	setUserRole: (id, role) =>
		request(`/v1/users/${encodeURIComponent(id)}/role`, {
			method: 'POST',
			body: JSON.stringify({ role })
		}),
	instanceInvites: () => request('/v1/instance/invites'),
	setInstanceInvites: (body) =>
		request('/v1/instance/invites', {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	createInvite: (body) =>
		request('/v1/invites', { method: 'POST', body: JSON.stringify(body) }),
	listInvites: () => request('/v1/invites'),
	revokeInvite: (id) =>
		request(`/v1/invites/${encodeURIComponent(id)}`, { method: 'DELETE' }),
	inviteStatus: (token) =>
		request(`/v1/invites/accept?token=${encodeURIComponent(token)}`),
	acceptInvite: (body) =>
		request('/v1/invites/accept', {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	enableTwoFactor: (password) =>
		request('/v1/auth/two-factor/enable', {
			method: 'POST',
			body: JSON.stringify({ password, method: 'totp' })
		}),
	verifyTwoFactor: (code) =>
		request('/v1/auth/two-factor/verify-totp', {
			method: 'POST',
			body: JSON.stringify({ code })
		}),
	slaSetEnabled: (enabled) =>
		request('/v1/sla/settings', {
			method: 'POST',
			body: JSON.stringify({ enabled })
		}),
	slaSetBusinessHours: (businessHours) =>
		request('/v1/sla/business-hours', {
			method: 'POST',
			body: JSON.stringify(businessHours)
		}),
	slaCreatePolicy: (body) =>
		request('/v1/sla/policies', { method: 'POST', body: JSON.stringify(body) }),
	slaPatchPolicy: (id, body) =>
		request(`/v1/sla/policies/${encodeURIComponent(id)}`, {
			method: 'PATCH',
			body: JSON.stringify(body)
		}),
	slaDeletePolicy: (id) =>
		request(`/v1/sla/policies/${encodeURIComponent(id)}`, { method: 'DELETE' }),
	listTemplates: () => request('/v1/email/templates'),
	createTemplate: (body) =>
		request('/v1/email/templates', { method: 'POST', body: JSON.stringify(body) }),
	patchTemplate: (key, body) =>
		request(`/v1/email/templates/${encodeURIComponent(key)}`, {
			method: 'PATCH',
			body: JSON.stringify(body)
		}),
	deleteTemplate: (key) =>
		request(`/v1/email/templates/${encodeURIComponent(key)}`, { method: 'DELETE' }),
	previewTemplate: (key, ticketId) =>
		request('/v1/email/templates/preview', {
			method: 'POST',
			body: JSON.stringify({ key, ticketId: ticketId ?? undefined })
		}),
	emailSettings: () => request('/v1/email'),
	saveEmailSettings: (body) =>
		request('/v1/email', { method: 'POST', body: JSON.stringify(body) }),
	testEmailConnection: (body) =>
		request('/v1/email/test-connection', {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	outboxProvider: () => request('/v1/outbox/provider'),
	outboxTestSend: (to) =>
		request('/v1/outbox/test', { method: 'POST', body: JSON.stringify({ to }) }),
	listRules: () => request('/v1/rules'),
	createRule: (body) =>
		request('/v1/rules', { method: 'POST', body: JSON.stringify(body) }),
	patchRule: (id, body) =>
		request(`/v1/rules/${encodeURIComponent(id)}`, {
			method: 'PATCH',
			body: JSON.stringify(body)
		}),
	deleteRule: (id) =>
		request(`/v1/rules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
	testRules: (body) =>
		request('/v1/rules/test', { method: 'POST', body: JSON.stringify(body) }),
	listApiKeys: () => request('/v1/keys'),
	createApiKey: (body) =>
		request('/v1/keys', { method: 'POST', body: JSON.stringify(body) }),
	revokeApiKey: (id) =>
		request(`/v1/keys/${encodeURIComponent(id)}`, { method: 'DELETE' }),
	listWebhooks: () => request('/v1/webhooks'),
	createWebhook: (body) =>
		request('/v1/webhooks', { method: 'POST', body: JSON.stringify(body) }),
	patchWebhook: (id, body) =>
		request(`/v1/webhooks/${encodeURIComponent(id)}`, {
			method: 'PATCH',
			body: JSON.stringify(body)
		}),
	deleteWebhook: (id) =>
		request(`/v1/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
	testWebhook: (id) =>
		request(`/v1/webhooks/${encodeURIComponent(id)}/test`, { method: 'POST' }),
	listWebhookDeliveries: (opts) => {
		const params = new URLSearchParams();
		if (opts?.webhookId) params.set('webhookId', opts.webhookId);
		if (opts?.status) params.set('status', opts.status);
		if (opts?.limit) params.set('limit', String(opts.limit));
		const qs = params.toString();
		return request(`/v1/webhooks/deliveries${qs ? `?${qs}` : ''}`);
	},
	retryWebhookDelivery: (id) =>
		request(`/v1/webhooks/deliveries/${encodeURIComponent(id)}/retry`, {
			method: 'POST'
		}),
	inboundWebhooks: () => request('/v1/webhooks/inbound'),
	setInboundDefaultClient: (clientId) =>
		request('/v1/webhooks/inbound', {
			method: 'POST',
			body: JSON.stringify({ clientId })
		}),
	patchInboundSource: (source, body) =>
		request(`/v1/webhooks/inbound/${encodeURIComponent(source)}`, {
			method: 'POST',
			body: JSON.stringify(body)
		}),
	createClient: (body) =>
		request('/v1/clients', { method: 'POST', body: JSON.stringify(body) }),
	updateClient: (id, body) =>
		request(`/v1/clients/${encodeURIComponent(id)}`, {
			method: 'PATCH',
			body: JSON.stringify(body)
		}),
	uploadClientLogo: (id, file) => {
		const form = new FormData();
		form.append('file', file);
		return request(`/v1/clients/${encodeURIComponent(id)}/logo`, {
			method: 'POST',
			body: form
		});
	},
	deleteClientLogo: (id) =>
		request(`/v1/clients/${encodeURIComponent(id)}/logo`, { method: 'DELETE' }),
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
