import { Client } from 'pg';

// The e2e suite runs against DATABASE_URL's database; it is created on
// demand so a bare Postgres works out of the box (the kipple DB user is a
// superuser in CI and in the compose deploys).
export default async function setup() {
	const raw = process.env.DATABASE_URL ?? 'postgres://kipple:kipple@localhost:5432/kipple';
	const url = new URL(raw);
	const admin = new Client({
		user: url.username,
		password: url.password,
		host: url.hostname,
		port: Number(url.port),
		database: 'postgres'
	});
	await admin.connect();
	try {
		const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [
			url.pathname.replace(/^\//, '')
		]);
		if (existing.rows.length === 0)
			await admin.query(`CREATE DATABASE "${url.pathname.replace(/^\//, '')}"`);
	} finally {
		await admin.end();
	}
}
