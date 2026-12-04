// registerApiRoutes.ts — the full /v1 route table.
//
// Patterns are relative to the /v1 mount. Two consumers:
//   1. the per-endpoint server routes (src/routes/v1/**/+server.ts) each
//      mount their one pattern from their domain's register function, and
//   2. the inject harness (compat/inject.ts) drives registerApiRoutes to
//      build the whole table for the e2e parity suite.
//
// The four instance-level routes (setup, me, preferences) register here
// directly; everything else lives in src/lib/routes/<domain>.ts.
import { badRequest, requireUser } from './access';
import { getAuth } from './auth';
import type { RouteTable } from './compat/http';
import { db } from './db';
import { clients, contactClients, settings, users } from './db/schema';
import { registerOpenApiRoutes } from './openapi';
import { registerAttachmentRoutes } from './routes/attachments';
import { normalizeBranding, registerClientRoutes } from './routes/clients';
import { registerContactRoutes } from './routes/contacts';
import { registerDefaultRoutes } from './routes/defaults';
import { registerEmailRoutes } from './routes/email';
import { registerEventRoutes } from './routes/events';
import { registerHoldRoutes } from './routes/holds';
import { registerInboundRoutes } from './routes/inbound';
import { registerInstanceUploadRoutes } from './routes/instance-uploads';
import { registerInviteRoutes } from './routes/invites';
import { registerKeyRoutes } from './routes/keys';
import { registerNotificationRoutes, registerPresenceRoutes } from './routes/notifications';
import { registerPortalRoutes } from './routes/portal';
import { registerProfileRoutes } from './routes/profile';
import { registerRuleRoutes } from './routes/rules';
import { registerSlaRoutes } from './routes/sla';
import { registerTicketRoutes } from './routes/tickets';
import { registerTimeRoutes } from './routes/time';
import { registerUploadRoutes } from './routes/uploads';
import { registerUserRoutes } from './routes/users';
import { registerWebhookRoutes } from './routes/webhooks';
import { seedDefaultTemplates } from './templates';
import { eq } from 'drizzle-orm';

import { type ClientBranding, PreferencesPatch, SetupRequest } from '$lib/shared';

async function instanceSetupRequired(): Promise<boolean> {
	const [row] = await db.select({ id: users.id }).from(users).limit(1);
	return row === undefined;
}

// /setup/status + /setup — the first-run wizard (owner account →
// superuser, instance name, default templates).
export async function registerSetupRoutes(app: RouteTable): Promise<void> {
	app.get('/setup/status', async () => ({
		setupRequired: await instanceSetupRequired()
	}));

	app.post('/setup', async (request, reply) => {
		const parsed = SetupRequest.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send(badRequest(parsed.error));
		}
		const { instanceName, ownerName, ownerEmail, password } = parsed.data;

		if (!(await instanceSetupRequired())) {
			return reply.code(409).send({ error: 'conflict', message: 'instance already set up' });
		}

		await db
			.insert(settings)
			.values({ key: 'instance', value: { name: instanceName } })
			.onConflictDoNothing();

		// default email templates, all disabled — nothing auto-sends until the
		// admin enables one (PLAN item 11)
		await seedDefaultTemplates();

		const { response, headers: responseHeaders } = await getAuth().api.signUpEmail({
			body: { name: ownerName, email: ownerEmail, password },
			context: { headers: new Headers() },
			returnHeaders: true
		});

		await db.update(users).set({ role: 'superuser' }).where(eq(users.email, ownerEmail));

		for (const cookie of responseHeaders.getSetCookie()) {
			reply.header('set-cookie', cookie);
		}
		return reply.code(200).send({ user: response.user });
	});
}

// /me + /preferences — the session + instance branding surface the UI reads.
export async function registerMeRoutes(app: RouteTable): Promise<void> {
	app.get('/me', async (request, reply) => {
		const session = await requireUser(request, reply);
		if (!session) return null;
		const [prefs] = await db
			.select({
				theme: users.theme,
				colorMode: users.colorMode,
				contactId: users.contactId,
				mfaRequired: users.mfaRequired
			})
			.from(users)
			.where(eq(users.id, session.user.id));
		const [themeSetting] = await db
			.select({ value: settings.value })
			.from(settings)
			.where(eq(settings.key, 'theme'));
		const instanceTheme = ((themeSetting?.value as { id?: string } | null) ?? {}).id ?? 'slate';
		const [agentThemeSetting] = await db
			.select({ value: settings.value })
			.from(settings)
			.where(eq(settings.key, 'agentTheme'));
		const agentDefaultTheme =
			((agentThemeSetting?.value as { id?: string } | null) ?? {}).id ?? 'console';
		const [instanceSetting] = await db
			.select({ value: settings.value })
			.from(settings)
			.where(eq(settings.key, 'instance'));
		const instanceName = ((instanceSetting?.value as { name?: string } | null) ?? {}).name ?? null;
		const [ssoSetting] = await db
			.select({ value: settings.value })
			.from(settings)
			.where(eq(settings.key, 'sso'));
		// Read-only seam: the flag is written by the real SSO integration
		// (Phase 3); absent = SSO off.
		const ssoEnabled = ((ssoSetting?.value as { enabled?: boolean } | null) ?? {}).enabled === true;
		let primaryClient: {
			id: string;
			name: string;
			domain: string | null;
			branding: ClientBranding | null;
		} | null = null;
		if (session.user.role === 'contact' && prefs?.contactId) {
			const links = await db
				.select({ clientId: contactClients.clientId, isPrimary: contactClients.isPrimary })
				.from(contactClients)
				.where(eq(contactClients.contactId, prefs.contactId));
			const primary = links.find((link) => link.isPrimary) ?? links[0];
			if (primary) {
				const [client] = await db.select().from(clients).where(eq(clients.id, primary.clientId));
				if (client) {
					primaryClient = {
						id: client.id,
						name: client.name,
						domain: client.domain,
						// the contact's own primary client only — no cross-client data
						branding: normalizeBranding(client.branding as ClientBranding | null)
					};
				}
			}
		}
		return {
			// mfaRequired rides the session token (stale until the next sign-in);
			// the live column wins so the UI can leave the MFA setup screen the
			// moment the gate self-clears (issue #32).
			user: {
				...session.user,
				mfaRequired: prefs?.mfaRequired ?? session.user.mfaRequired
			},
			// /v1/me is unreachable with an API key (it is outside the key scope
			// table), so the key-auth union branch never reaches this line — the
			// narrowing keeps the types honest.
			sessionId: 'session' in session ? session.session.id : '',
			instanceTheme,
			agentDefaultTheme,
			instanceName,
			ssoEnabled,
			contactId: prefs?.contactId ?? null,
			primaryClient,
			preferences: {
				theme: prefs?.theme ?? null,
				colorMode: prefs?.colorMode ?? 'system'
			}
		};
	});

	app.patch('/preferences', async (request, reply) => {
		const session = await requireUser(request, reply);
		if (!session) return null;
		const parsed = PreferencesPatch.safeParse(request.body ?? {});
		if (!parsed.success) {
			return reply.code(400).send(badRequest(parsed.error));
		}
		const patch: { theme?: string | null; colorMode?: string } = {};
		if (parsed.data.theme !== undefined) patch.theme = parsed.data.theme;
		if (parsed.data.colorMode !== undefined) patch.colorMode = parsed.data.colorMode;
		await db.update(users).set(patch).where(eq(users.id, session.user.id));
		const [row] = await db
			.select({ theme: users.theme, colorMode: users.colorMode })
			.from(users)
			.where(eq(users.id, session.user.id));
		return { theme: row?.theme ?? null, colorMode: row?.colorMode ?? 'system' };
	});
}

export async function registerApiRoutes(app: RouteTable): Promise<void> {
	await registerAttachmentRoutes(app);
	await registerClientRoutes(app);
	await registerContactRoutes(app);
	await registerDefaultRoutes(app);
	await registerHoldRoutes(app);
	await registerEmailRoutes(app);
	await registerEventRoutes(app);
	await registerInviteRoutes(app);
	await registerKeyRoutes(app);
	await registerMeRoutes(app);
	await registerNotificationRoutes(app);
	await registerOpenApiRoutes(app);
	await registerPresenceRoutes(app);
	await registerPortalRoutes(app);
	await registerProfileRoutes(app);
	await registerRuleRoutes(app);
	await registerSetupRoutes(app);
	await registerSlaRoutes(app);
	await registerTicketRoutes(app);
	await registerTimeRoutes(app);
	await registerUserRoutes(app);
	await registerInstanceUploadRoutes(app);
	await registerUploadRoutes(app);
	await registerWebhookRoutes(app);
	await registerInboundRoutes(app);
}
