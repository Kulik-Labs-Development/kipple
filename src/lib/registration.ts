// The unified /v1 route table. Built once per process on first use; the
// per-endpoint server routes (src/routes/v1/**/+server.ts, via $lib/endpoints)
// dispatch through it and the inject harness (compat/inject.ts) drives the
// same registrations through buildApp().
import { type RouteTable, createTable } from './compat/http';
import { registerApiRoutes } from './registerApiRoutes';

let tablePromise: Promise<RouteTable> | null = null;

export function unifiedTable(): Promise<RouteTable> {
	tablePromise ??= (async () => {
		const table = createTable();
		await registerApiRoutes(table);
		return table;
	})();
	return tablePromise;
}
