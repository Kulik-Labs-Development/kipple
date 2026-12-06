import { handlerFor } from '#lib/endpoints';

// /webhooks/deliveries/:id/retry — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/webhooks/deliveries/:id/retry');

export { POST };
