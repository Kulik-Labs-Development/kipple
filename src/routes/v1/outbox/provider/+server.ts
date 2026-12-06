import { handlerFor } from '#lib/endpoints';

// /outbox/provider — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/outbox/provider');

export { GET };
