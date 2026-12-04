import { handlerFor } from '$lib/endpoints';

// /outbox — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/outbox');

export { GET };
