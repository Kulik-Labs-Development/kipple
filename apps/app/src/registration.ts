// The unified /v1 route table. Built once per process on first use; every
// request dispatches through it (routes/v1/[...api]/+server.ts) and the
// inject harness (compat/inject.ts) drives the same registrations through
// buildApp().

import { createTable, type RouteTable } from './compat/http'
import { registerApiRoutes } from './registerApiRoutes'

let tablePromise: Promise<RouteTable> | null = null

export function unifiedTable(): Promise<RouteTable> {
  tablePromise ??= (async () => {
    const table = createTable()
    await registerApiRoutes(table)
    return table
  })()
  return tablePromise
}
