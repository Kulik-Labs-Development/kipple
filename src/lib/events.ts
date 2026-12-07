import { randomUUID } from 'node:crypto';

// Lightweight SSE event channel (issue #96). One in-memory client registry
// per API process: connected clients subscribe, and the presence write sites
// (sign-in hook, PATCH /api/me/presence) fan out a frame to every client.
//
// v1 shape decisions (flagged in the PR):
// - presence is the only event type for now; the frame format
//   (`event: <name>\ndata: <json>`) already carries a generic event name, so
//   later event types (notification arrival, ticket changes) ride the same
//   connection without a protocol change.
// - fan-out is per-process: a horizontal scale-out of the API container
//   would need a shared bus (e.g. Redis pub/sub) — the standard self-hosted
//   deploy is a single API container, same constraint class as the 30s
//   polling the channel replaces.
//
// SvelteKit port note: the old GET /api/events reply.hijack() path is
// replaced by the native SSE stream served by the events route handler, which
// registers a send callback with the registry below (same frames, same
// heartbeat). Fanning the in-process job events (src/lib/jobs.ts) out to
// connected browsers is the known-complex part and stays a TODO.

type SendFrame = (frame: string) => void;

const clients = new Map<string, SendFrame>();

export function registerClient(send: SendFrame): () => void {
	const clientId = randomUUID();
	clients.set(clientId, send);
	return () => {
		clients.delete(clientId);
	};
}

export function frame(event: string, payload: unknown): string {
	return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

// Fan out one event to every connected client. Fire-and-forget from the
// write sites; a dead socket drops its frame (the client reconnects and
// re-syncs from its next fetch).
export function broadcastEvent(event: string, payload: unknown): void {
	if (clients.size === 0) return;
	const text = frame(event, payload);
	for (const send of clients.values()) send(text);
}

export function sendPresenceEvent(userId: string, presence: string): void {
	broadcastEvent('presence', { userId, presence });
}

export function sendTicketEvent(ticketId: string): void {
	broadcastEvent('ticket', { ticketId });
}
