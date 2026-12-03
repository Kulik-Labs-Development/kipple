import { json } from '@sveltejs/kit';

// The compose healthcheck endpoint (unchanged shape from the old api).
export function GET() {
	return json({ ok: true, service: 'api' });
}
