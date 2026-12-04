import { handlerFor } from '$lib/endpoints';

// /webhooks — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/webhooks');

export { GET, POST };
