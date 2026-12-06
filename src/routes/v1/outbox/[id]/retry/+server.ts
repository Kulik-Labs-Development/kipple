import { handlerFor } from '#lib/endpoints';

// /outbox/:id/retry — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/outbox/:id/retry');

export { POST };
