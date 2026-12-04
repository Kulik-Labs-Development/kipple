import { db } from './index';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { existsSync } from 'node:fs';
import path from 'node:path';
import pino from 'pino';

const log = pino({ name: 'migrate' });

function migrationsFolder(): string | null {
	const cwd = process.cwd();
	// The repo-root drizzle/ folder (a copy of the old api's, unchanged).
	// The built artifact runs with cwd = the app root (the Docker image's
	// /app) or one level above it (running the build output from its own
	// directory); dev/test runs from the repo root.
	const candidates = [
		process.env.MIGRATIONS_FOLDER,
		path.resolve(cwd, 'drizzle'),
		path.resolve(cwd, '../drizzle')
	].filter((value): value is string => Boolean(value));
	return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

export async function runMigrations(): Promise<void> {
	const folder = migrationsFolder();
	if (!folder) {
		log.warn('migrations folder not found; skipping');
		return;
	}
	await migrate(db, { migrationsFolder: folder });
	log.info({ folder }, 'migrations applied');
}
