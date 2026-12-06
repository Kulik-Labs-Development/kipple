import { handlerFor } from '#lib/endpoints';

// /outbox/test — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/outbox/test');

export { POST };
