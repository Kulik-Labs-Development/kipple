import { handlerFor } from '#lib/endpoints';

// /sla/config — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/sla/config');

export { GET };
