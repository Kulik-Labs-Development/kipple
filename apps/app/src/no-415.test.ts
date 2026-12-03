import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from './compat/inject'
import { db } from './db'
import { runMigrations } from './db/migrate'
import { audit, clients, contactClients, contacts, tickets, timeEntries, updates, users } from './db/schema'
import { registerApiRoutes } from './registerApiRoutes'
import { eq } from 'drizzle-orm'

// The 415 regression (parity requirement, SPEC item 5).
//
// History: the old web client's request() helper attached
// `Content-Type: application/json` to every non-FormData request, so
// body-less requests (the timer-stop POST, the user-remove DELETE) carried
// a JSON content-type with an empty body and Fastify rejected them with
// FST_ERR_CTP_EMPTY_JSON_BODY (415) before the route handler ran. The web
// helper was fixed 09-02, but the PARITY REQUIREMENT stands for the new
// stack: a body-less, no-content-type POST to a body-less route with a
// valid session must reach the handler and get the route's real answer
// (200/409 for time/stop) — never a 415.

type App = Awaited<ReturnType<typeof buildApp>>

const owner = {
  instanceName: 'Kulik Labs IT',
  ownerName: 'Max Kulik',
  ownerEmail: 'max@kuliklabs.dev',
  password: 'correct-horse-battery',
}

function cookiesFrom(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers['set-cookie']
  const list = Array.isArray(raw) ? raw : [raw]
  return list
    .filter(Boolean)
    .map((cookie) => String(cookie).split(';')[0])
    .join('; ')
}

async function wipe() {
  await db.delete(timeEntries)
  await db.delete(updates)
  await db.delete(tickets)
  await db.delete(contactClients)
  await db.delete(contacts)
  await db.delete(clients)
  await db.delete(audit)
  await db.delete(users)
}

describe('415 regression — body-less POSTs with a valid session', () => {
  let app: App
  let cookie: string
  let ticketA: string

  beforeAll(async () => {
    await runMigrations()
    await wipe()
    app = await buildApp(registerApiRoutes)
    const setup = await app.inject({ method: 'POST', url: '/v1/setup', payload: owner })
    expect(setup.statusCode).toBe(200)
    const login = await app.inject({
      method: 'POST',
      url: '/v1/auth/sign-in/email',
      payload: { email: owner.ownerEmail, password: owner.password },
    })
    expect(login.statusCode).toBe(200)
    cookie = cookiesFrom(login)
    const clientRes = await app.inject({
      method: 'POST',
      url: '/v1/clients',
      headers: { cookie },
      payload: { name: 'Acme Corp' },
    })
    expect(clientRes.statusCode).toBe(201)
    const ticketRes = await app.inject({
      method: 'POST',
      url: '/v1/tickets',
      headers: { cookie },
      payload: { clientId: clientRes.json().id, subject: 'Printer is on fire' },
    })
    expect(ticketRes.statusCode).toBe(201)
    ticketA = ticketRes.json().id
  })

  afterAll(async () => {
    await wipe()
  })

  it('a body-less, no-content-type POST /v1/time/stop is not a 415', async () => {
    // start a timer so the stop has something to stop
    const start = await app.inject({
      method: 'POST',
      url: '/v1/time/start',
      headers: { cookie },
      payload: { ticketId: ticketA, note: 'body-less regression' },
    })
    expect(start.statusCode).toBe(201)

    // THE regression shape: no body, no content-type — exactly what
    // request() sent before the 09-02 web fix.
    const res = await app.inject({ method: 'POST', url: '/v1/time/stop', headers: { cookie } })
    expect(res.statusCode).toBe(200)
    expect(res.json().durationS).toBeGreaterThanOrEqual(1)

    // the route's real answer when there is nothing to stop: 409, not 415
    const again = await app.inject({ method: 'POST', url: '/v1/time/stop', headers: { cookie } })
    expect(again.statusCode).toBe(409)
    expect(again.json()).toEqual({ error: 'conflict', message: 'no running timer to stop' })
  })

  it('a body-less POST with an explicit empty JSON content-type is not a 415', async () => {
    // the exact 09-02 web-client shape (Content-Type set, body empty):
    // the old stack 415'd here (FST_ERR_CTP_EMPTY_JSON_BODY); the new one
    // treats the empty body as absent and runs the handler.
    const start = await app.inject({
      method: 'POST',
      url: '/v1/time/start',
      headers: { cookie },
      payload: { ticketId: ticketA },
    })
    expect(start.statusCode).toBe(201)
    const res = await app.inject({
      method: 'POST',
      url: '/v1/time/stop',
      headers: { cookie, 'content-type': 'application/json' },
      payload: '',
    })
    expect(res.statusCode).toBe(200)
  })

  it('body-less DELETE with a session still works (the other 09-02 shape)', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/v1/time/entries',
      headers: { cookie },
      payload: {
        ticketId: ticketA,
        startedAt: new Date(Date.now() - 3_600_000).toISOString(),
        durationS: 600,
      },
    })
    expect(created.statusCode).toBe(201)
    const res = await app.inject({
      method: 'DELETE',
      url: `/v1/time/${created.json().id}`,
      headers: { cookie },
    })
    expect(res.statusCode).toBe(204)
  })

  it('body-less POST without a session is 401 (handler ran, not 415)', async () => {
    const res = await app.inject({ method: 'POST', url: '/v1/time/stop' })
    expect(res.statusCode).toBe(401)
  })

  it('an unparseable JSON body is still a 400 (not swallowed as body-less)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/tickets',
      headers: { cookie, 'content-type': 'application/json' },
      payload: '{not json',
    })
    expect(res.statusCode).toBe(400)
  })

  it('a body-less PATCH /v1/time/:id reaches the handler (400 from zod, not 415)', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/v1/time/entries',
      headers: { cookie },
      payload: {
        ticketId: ticketA,
        startedAt: new Date(Date.now() - 3_600_000).toISOString(),
        durationS: 600,
      },
    })
    expect(created.statusCode).toBe(201)
    const res = await app.inject({
      method: 'PATCH',
      url: `/v1/time/${created.json().id}`,
      headers: { cookie },
    })
    // The contract: the body pipeline never blocked a body-less PATCH with
    // a 415 — the handler ran (it parses `body ?? {}` as a no-op patch).
    expect(res.statusCode).not.toBe(415)
    expect(res.statusCode).not.toBe(413)
    await db.delete(timeEntries).where(eq(timeEntries.id, created.json().id))
  })
})
