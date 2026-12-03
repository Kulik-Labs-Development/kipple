import type { RouteTable } from '../compat/http'
import { requireUser } from '../access'
import { frame, registerClient } from '../events'

// SSE event channel (issue #96): the presence fan-out rides this connection.
// Contacts may connect (the payload is presence only), but only staff render
// it; the web only opens the stream in the workspace.
//
// SvelteKit port: the old reply.hijack() + raw-socket write is the native
// SSE stream below — same headers, same hello frame, same 25s heartbeat,
// same registry.
//
// TODO(M2): the BullMQ/Redis bridge — fan the worker's event stream (Redis
// pub/sub) into the in-process registry in events.ts so worker-side events
// reach connected browsers. M1 pins the endpoint shape + presence parity;
// payload parity is M2.
export async function registerEventRoutes(app: RouteTable): Promise<void> {
  app.get('/events', async (request, reply) => {
    const session = await requireUser(request, reply)
    if (!session) return
    const encoder = new TextEncoder()
    let closed = false
    let ctrl: ReadableStreamDefaultController<Uint8Array>
    const send = (text: string) => {
      if (closed) return
      try {
        ctrl.enqueue(encoder.encode(text))
      } catch {
        closed = true
      }
    }
    const unregister = registerClient(send)
    const heartbeat = setInterval(() => send(': ping\n\n'), 25_000)
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        ctrl = controller
        send(frame('hello', { ok: true }))
      },
      cancel() {
        closed = true
        clearInterval(heartbeat)
        unregister()
      },
    })
    return new Response(stream, {
      status: 200,
      headers: {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      },
    })
  })
}
