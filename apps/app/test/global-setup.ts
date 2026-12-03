import { Client } from 'pg'

// The app's e2e suite (ported from @kipple/api) runs against its OWN
// database, `<db>_app`, so it can share a Postgres instance with the
// @kipple/api suite without the two suites' schema wipes racing. The
// database is created on demand — the kipple DB user is a superuser in
// CI (the service container's default user) and in the compose deploys.
export default async function setup() {
  const raw = process.env.DATABASE_URL ?? 'postgres://kipple:kipple@localhost:5432/kipple'
  const url = new URL(raw)
  const appName = `${url.pathname.replace(/^\//, '')}_app`
  const admin = new Client({
    user: url.username,
    password: url.password,
    host: url.hostname,
    port: Number(url.port),
    database: 'postgres',
  })
  await admin.connect()
  try {
    const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [appName])
    if (existing.rows.length === 0) await admin.query(`CREATE DATABASE "${appName}"`)
  } finally {
    await admin.end()
  }
  url.pathname = `/${appName}`
  process.env.DATABASE_URL = url.toString()
}
