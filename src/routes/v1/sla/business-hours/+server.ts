import { handlerFor } from '#lib/endpoints';

// /sla/business-hours — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/sla/business-hours');

export { POST };
