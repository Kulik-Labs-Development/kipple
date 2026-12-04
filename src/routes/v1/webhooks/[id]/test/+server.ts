import { handlerFor } from '$lib/endpoints';

// /webhooks/:id/test — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/webhooks/:id/test');

export { POST };
