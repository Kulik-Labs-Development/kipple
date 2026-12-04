import { handlerFor } from '$lib/endpoints';

// /webhooks/inbound/:source/:secret — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/webhooks/inbound/:source/:secret');

export { POST };
