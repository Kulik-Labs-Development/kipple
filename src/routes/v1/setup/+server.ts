import { handlerFor } from '$lib/endpoints';

// /setup — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/setup');

export { POST };
