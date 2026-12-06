import { handlerFor } from '#lib/endpoints';

// /webhooks/inbound — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/webhooks/inbound');

export { GET, POST };
