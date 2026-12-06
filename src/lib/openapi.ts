import type { RouteTable } from './compat/http';

import {
	API_KEY_SCOPES,
	HOLD_REASONS,
	ThemeId,
	TicketPriority,
	TicketStatus
} from '#lib/shared';

// OpenAPI 3.1 for the public REST API (Phase 2, row 1).
//
// The request/response schema shapes are hand-written next to the SHARED
// Zod schemas (the objects the routes validate against): the
// zod-to-json-schema bridge parses v3 objects only (its 3.25.2 runtime
// returns {} for a v4 object) and no v4-native bridge exists on the
// registry (checked 12-06), while the validation layer is v4. Enum values
// are pulled from the same const arrays the schemas use, and
// openapi.test.ts pins every spec object's field set to the v4 shape, so
// a renamed or added field fails the gate. Paths are a curated list (key
// management + the clients/contacts/tickets/updates core) described by
// hand. Served at GET /v1/openapi.json with the bearer security scheme.

type SchemaName =
	| 'ApiKeyCreate'
	| 'ApiKeyView'
	| 'ClientCreate'
	| 'ClientUpdate'
	| 'ContactCreate'
	| 'ContactUpdate'
	| 'TicketCreate'
	| 'TicketUpdate'
	| 'UpdateCreate';

const DATE = { type: 'string', format: 'date-time' } as const;
const NULLABLE_DATE = { anyOf: [{ ...DATE }, { type: 'null' }] } as const;
const NULLABLE_ID = { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] } as const;

const BRANDING = {
	type: 'object',
	properties: {
		themeId: { enum: [...ThemeId.options] },
		accent: { type: 'string', pattern: '^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$' },
		logoUrl: {
			anyOf: [
				{ type: 'string', format: 'uri', maxLength: 2048 },
				{ type: 'string', pattern: '^client-logo-[a-z0-9-]{6,64}$' }
			]
		}
	}
} as const;

const EMAIL_DOMAIN = {
	type: 'string',
	minLength: 1,
	maxLength: 253,
	pattern: '^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$'
} as const;

const TAGS = { type: 'array', items: { type: 'string', minLength: 1, maxLength: 50 }, maxItems: 20 } as const;

// Hand-written 3.1 shapes mirroring the shared Zod schemas (see the file
// header for why the bridge is gone): the enum values come from the same
// const arrays the schemas use, and openapi.test.ts pins the field sets.
const SCHEMAS: Record<SchemaName, Record<string, unknown>> = {
	ApiKeyCreate: {
		type: 'object',
		properties: {
			name: { type: 'string', minLength: 1, maxLength: 100 },
			scopes: {
				type: 'array',
				items: { enum: [...API_KEY_SCOPES] },
				minItems: 1,
				maxItems: API_KEY_SCOPES.length
			},
			expiresAt: { ...NULLABLE_DATE }
		},
		required: ['name', 'scopes']
	},
	ApiKeyView: {
		type: 'object',
		properties: {
			id: { type: 'string' },
			name: { type: 'string' },
			prefix: { type: 'string' },
			scopes: { type: 'array', items: { type: 'string' } },
			createdAt: { ...DATE },
			lastUsedAt: { ...NULLABLE_DATE },
			expiresAt: { ...NULLABLE_DATE },
			revokedAt: { ...NULLABLE_DATE }
		},
		required: ['id', 'name', 'prefix', 'scopes', 'createdAt', 'lastUsedAt', 'expiresAt', 'revokedAt']
	},
	ClientCreate: {
		type: 'object',
		properties: {
			name: { type: 'string', minLength: 1, maxLength: 200 },
			domain: { type: 'string', maxLength: 253 },
			slaPolicyId: { ...NULLABLE_ID },
			branding: { ...BRANDING },
			selfRegDomains: {
				type: 'array',
				items: { ...EMAIL_DOMAIN },
				minItems: 1,
				maxItems: 10
			}
		},
		required: ['name']
	},
	ClientUpdate: {
		type: 'object',
		properties: {
			name: { type: 'string', minLength: 1, maxLength: 200 },
			domain: { type: 'string', maxLength: 253 },
			slaPolicyId: { ...NULLABLE_ID },
			branding: { ...BRANDING },
			selfRegDomains: {
				anyOf: [
					{ type: 'array', items: { ...EMAIL_DOMAIN }, minItems: 1, maxItems: 10 },
					{ type: 'null' }
				]
			}
		}
	},
	ContactCreate: {
		type: 'object',
		properties: {
			name: { type: 'string', minLength: 1, maxLength: 200 },
			email: { type: 'string', format: 'email', maxLength: 254 },
			phone: { type: 'string', maxLength: 40 }
		},
		required: ['name', 'email']
	},
	ContactUpdate: {
		type: 'object',
		properties: {
			name: { type: 'string', minLength: 1, maxLength: 200 },
			email: { type: 'string', format: 'email', maxLength: 254 },
			phone: { type: 'string', maxLength: 40 }
		}
	},
	TicketCreate: {
		type: 'object',
		properties: {
			clientId: { type: 'string', minLength: 1 },
			subject: { type: 'string', minLength: 1, maxLength: 300 },
			body: { type: 'string', maxLength: 50000 },
			priority: { enum: [...TicketPriority.options] },
			assignedTo: { ...NULLABLE_ID },
			tags: { ...TAGS }
		},
		required: ['clientId', 'subject']
	},
	TicketUpdate: {
		type: 'object',
		properties: {
			clientId: { type: 'string', minLength: 1 },
			slaPolicyId: { ...NULLABLE_ID },
			subject: { type: 'string', minLength: 1, maxLength: 300 },
			status: { enum: [...TicketStatus.options] },
			holdOn: { anyOf: [{ enum: [...HOLD_REASONS] }, { type: 'null' }] },
			priority: { enum: [...TicketPriority.options] },
			assignedTo: { ...NULLABLE_ID },
			tags: { ...TAGS }
		}
	},
	UpdateCreate: {
		type: 'object',
		properties: {
			kind: { enum: ['public', 'internal'] },
			body: { type: 'string', minLength: 1, maxLength: 100000 },
			uploadIds: {
				type: 'array',
				items: { type: 'string', minLength: 1, maxLength: 64 },
				maxItems: 10
			}
		},
		required: ['body']
	}
};

function ref(name: SchemaName): Record<string, unknown> {
	return { $ref: `#/components/schemas/${name}` };
}

const ERROR_SCHEMA = {
	type: 'object',
	properties: {
		error: { type: 'string' },
		message: { type: 'string' }
	},
	required: ['error', 'message']
} as const;

function errorResponses(extra: Record<number, string> = {}) {
	const base: Record<string, unknown> = {
		400: { description: 'Bad request', content: { 'application/json': { schema: ERROR_SCHEMA } } },
		401: {
			description: 'Not signed in (session) or invalid api key',
			content: { 'application/json': { schema: ERROR_SCHEMA } }
		},
		403: {
			description: 'Insufficient role or api key scope',
			content: { 'application/json': { schema: ERROR_SCHEMA } }
		},
		404: {
			description: 'Not found (or out of client scope — no existence leaks)',
			content: { 'application/json': { schema: ERROR_SCHEMA } }
		}
	};
	for (const [status, description] of Object.entries(extra)) {
		base[status] = {
			description,
			content: { 'application/json': { schema: ERROR_SCHEMA } }
		};
	}
	return base;
}

function json(content: Record<string, unknown>) {
	return { 'application/json': { schema: content } };
}

// Guard for a genuinely 3.1 document: normalize any 3.0-style
// `nullable: true` that slips into the hand-written shapes to the 3.1
// anyOf-null form.
function toOpenApi31(node: unknown): unknown {
	if (Array.isArray(node)) return node.map(toOpenApi31);
	if (node === null || typeof node !== 'object') return node;
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
		out[key] = toOpenApi31(value);
	}
	if (out.nullable === true) {
		const { nullable: _nullable, ...rest } = out;
		return { anyOf: [rest, { type: 'null' }] };
	}
	return out;
}

function ticketQueryParams() {
	return [
		{ name: 'status', in: 'query', schema: { type: 'string' } },
		{ name: 'priority', in: 'query', schema: { type: 'string' } },
		{ name: 'clientId', in: 'query', schema: { type: 'string' } },
		{ name: 'assignedTo', in: 'query', schema: { type: 'string' } },
		{ name: 'q', in: 'query', schema: { type: 'string' } }
	] as const;
}

export function buildOpenApiSpec(): Record<string, unknown> {
	return {
		openapi: '3.1.0',
		info: {
			title: 'Kipple REST API v1',
			version: '1.0.0',
			description: [
				'Ticketing + client-portal API for a single MSP instance.',
				'',
				'Authentication: session cookie (browser) or `Authorization: Bearer kip_...`',
				'API key. A key acts as its creating user — all RBAC and client',
				'scoping rules apply, and a key is gated to the scopes it was minted',
				'with. Request/response bodies are validated by the shared Zod',
				'schemas referenced below.'
			].join('\n')
		},
		servers: [{ url: '/', description: 'this instance' }],
		components: {
			securitySchemes: {
				bearerAuth: {
					type: 'http',
					scheme: 'bearer',
					bearerFormat: 'Kipple API key (kip_...)',
					description: 'A Kipple API key, or (for browser sessions) the session cookie instead.'
				}
			},
			schemas: Object.fromEntries(
				(Object.keys(SCHEMAS) as SchemaName[]).map((name) => [
					name,
					toOpenApi31(SCHEMAS[name])
				])
			)
		},
		security: [{ bearerAuth: [] }],
		paths: {
			'/v1/keys': {
				get: {
					summary: 'List API keys',
					description: 'Superuser. Returns key metadata only — never the hash or the full key.',
					responses: {
						200: {
							description: 'The instance API keys',
							content: json({ type: 'array', items: ref('ApiKeyView') })
						},
						...errorResponses()
					}
				},
				post: {
					summary: 'Create an API key',
					description:
						'Superuser. The full key is returned EXACTLY ONCE in this response; only its sha256 hash and a display prefix are stored.',
					requestBody: { required: true, content: json(ref('ApiKeyCreate')) },
					responses: {
						201: {
							description: 'The created key (full key included, once)',
							content: json({
								allOf: [
									ref('ApiKeyView'),
									{ type: 'object', properties: { key: { type: 'string' } } }
								]
							})
						},
						...errorResponses({ 409: 'A key with this name already exists for this user' })
					}
				}
			},
			'/v1/keys/{id}': {
				delete: {
					summary: 'Revoke an API key',
					parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
					responses: {
						200: { description: 'The revoked key', content: json(ref('ApiKeyView')) },
						...errorResponses({ 409: 'Already revoked' })
					}
				}
			},
			'/v1/clients': {
				get: {
					summary: 'List clients',
					description: 'Any signed-in user; client-scoped (contacts see only their own clients).',
					responses: {
						200: {
							description: 'Clients',
							content: json({
								type: 'array',
								items: {
									type: 'object',
									properties: {
										id: { type: 'string' },
										name: { type: 'string' },
										domain: { anyOf: [{ type: 'string' }, { type: 'null' }] }
									},
									required: ['id', 'name']
								}
							})
						},
						...errorResponses()
					}
				},
				post: {
					summary: 'Create a client',
					description: 'Staff (agent or above).',
					requestBody: { required: true, content: json(ref('ClientCreate')) },
					responses: {
						201: { description: 'The created client', content: json(ref('ClientCreate')) },
						...errorResponses()
					}
				}
			},
			'/v1/clients/{id}': {
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				get: {
					summary: 'Get a client',
					responses: { 200: { description: 'The client' }, ...errorResponses() }
				},
				patch: {
					summary: 'Update a client',
					description: 'Staff (agent or above).',
					requestBody: { required: true, content: json(ref('ClientUpdate')) },
					responses: { 200: { description: 'The updated client' }, ...errorResponses() }
				},
				delete: {
					summary: 'Delete a client',
					description: 'Admin or above. 409 while the client has tickets.',
					responses: {
						204: { description: 'Deleted' },
						...errorResponses({ 409: 'Client still has tickets' })
					}
				}
			},
			'/v1/clients/{clientId}/contacts': {
				parameters: [{ name: 'clientId', in: 'path', required: true, schema: { type: 'string' } }],
				get: {
					summary: 'List a client contacts',
					responses: {
						200: { description: 'Contacts', content: json({ type: 'array' }) },
						...errorResponses()
					}
				},
				post: {
					summary: 'Create a contact on a client',
					description: 'Staff (agent or above).',
					requestBody: { required: true, content: json(ref('ContactCreate')) },
					responses: {
						201: { description: 'The created contact', content: json(ref('ContactCreate')) },
						...errorResponses()
					}
				}
			},
			'/v1/contacts/{id}': {
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				get: {
					summary: 'Get a contact',
					responses: { 200: { description: 'The contact' }, ...errorResponses() }
				},
				patch: {
					summary: 'Update a contact',
					description: 'Staff (agent or above).',
					requestBody: { required: true, content: json(ref('ContactUpdate')) },
					responses: { 200: { description: 'The updated contact' }, ...errorResponses() }
				}
			},
			'/v1/tickets': {
				get: {
					summary: 'List tickets',
					description:
						'Any signed-in user; client-scoped (contacts see only their own clients, no deleted tickets, no internal updates).',
					parameters: [...ticketQueryParams()],
					responses: {
						200: { description: 'Tickets (max 200, newest updated first)' },
						...errorResponses()
					}
				},
				post: {
					summary: 'Create a ticket',
					description:
						'Any signed-in user on a client they can see; staff get SLA/alias/queue behavior, contacts a public ticket.',
					requestBody: { required: true, content: json(ref('TicketCreate')) },
					responses: {
						201: { description: 'The created ticket' },
						...errorResponses()
					}
				}
			},
			'/v1/tickets/{id}': {
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				get: {
					summary: 'Get a ticket with its updates',
					responses: {
						200: {
							description: 'The ticket (+updates; SLA fields and internal updates are staff-only)'
						},
						...errorResponses()
					}
				},
				patch: {
					summary: 'Update a ticket',
					description: 'Staff (agent or above).',
					requestBody: { required: true, content: json(ref('TicketUpdate')) },
					responses: { 200: { description: 'The updated ticket' }, ...errorResponses() }
				},
				delete: {
					summary: 'Soft-delete a ticket',
					description: 'Staff (agent or above). Sets status=deleted (email history preserved).',
					responses: { 204: { description: 'Deleted' }, ...errorResponses() }
				}
			},
			'/v1/tickets/{id}/updates': {
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				post: {
					summary: 'Add a public or internal update',
					description:
						'Any signed-in user on a ticket they can see; contact updates are forced public. JSON body (multipart file mode also exists).',
					requestBody: { required: true, content: json(ref('UpdateCreate')) },
					responses: {
						201: { description: 'The created update' },
						...errorResponses()
					}
				}
			}
		}
	};
}

export async function registerOpenApiRoutes(app: RouteTable): Promise<void> {
	app.get('/openapi.json', async () => buildOpenApiSpec());
}
