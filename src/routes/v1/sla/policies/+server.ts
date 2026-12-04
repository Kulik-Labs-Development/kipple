import { handlerFor } from '$lib/endpoints';

// /sla/policies — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/sla/policies');

export { GET, POST };
