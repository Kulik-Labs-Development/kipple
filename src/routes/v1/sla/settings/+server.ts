import { handlerFor } from '#lib/endpoints';

// /sla/settings — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/sla/settings');

export { POST };
