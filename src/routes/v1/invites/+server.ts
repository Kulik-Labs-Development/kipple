import { handlerFor } from '$lib/endpoints';

// /invites — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/invites');

export { GET, POST };
