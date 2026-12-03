import { existsSync } from 'node:fs'
import path from 'node:path'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pino from 'pino'
import { db } from './index'

const log = pino({ name: 'migrate' })

function migrationsFolder(): string | null {
  const cwd = process.cwd()
  // This app's own migrations folder (a copy of the api's, unchanged). The
  // built artifact runs from apps/app/build (cwd) or the repo root; the dev
  // / test run has cwd = apps/app. Resolve against the app root rather than
  // only the old api's folder — apps/api is removed from the repo at the
  // cutover (M3), so the app must not depend on it to find its migrations.
  const candidates = [
    process.env.MIGRATIONS_FOLDER,
    path.resolve(cwd, 'drizzle'),
    path.resolve(cwd, 'apps/app/drizzle'),
    // The build output sits in apps/app/build, so the drizzle folder is one
    // level up when the adapter-node entry is run from its own directory.
    path.resolve(cwd, '../drizzle'),
  ].filter((value): value is string => Boolean(value))
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

export async function runMigrations(): Promise<void> {
  const folder = migrationsFolder()
  if (!folder) {
    log.warn('migrations folder not found; skipping')
    return
  }
  await migrate(db, { migrationsFolder: folder })
  log.info({ folder }, 'migrations applied')
}
