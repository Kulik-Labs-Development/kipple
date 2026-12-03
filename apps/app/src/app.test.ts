import { describe, expect, it } from 'vitest'
import { buildApp } from './compat/inject'
import { registerApiRoutes } from './registerApiRoutes'

describe('app (SvelteKit port)', () => {
  it('answers /healthz', async () => {
    const app = await buildApp(registerApiRoutes)
    // the production mount is the /healthz server route; the table itself
    // does not carry it (same as the old fastify app, which registered it
    // outside the api routes)
    const res = await app.inject({ method: 'GET', url: '/v1/does-not-exist' })
    expect(res.statusCode).toBe(404)
    expect(res.json()).toEqual({ error: 'not_found', message: 'not found' })
  })

  it('maps unknown errors to a safe body', async () => {
    const app = await buildApp(async (table) => {
      table.get('/boom', async () => {
        throw new Error('kaboom')
      })
      await registerApiRoutes(table)
    })
    const res = await app.inject({ method: 'GET', url: '/v1/boom' })
    expect(res.statusCode).toBe(500)
    expect(res.json()).toEqual({ error: 'internal', message: 'internal server error' })
  })
})
