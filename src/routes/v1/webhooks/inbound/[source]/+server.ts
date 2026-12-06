import { handlerFor } from '#lib/endpoints';

// /webhooks/inbound/:source — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/webhooks/inbound/:source');

export { POST };
