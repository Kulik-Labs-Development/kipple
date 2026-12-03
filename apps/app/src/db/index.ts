import * as schema from './schema';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

const connectionString =
	process.env.DATABASE_URL ?? 'postgres://kipple:kipple@localhost:5432/kipple';

export const pool = new Pool({ connectionString });
export const db = drizzle(pool, { schema });
export type Database = typeof db;
