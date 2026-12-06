import { handlerFor } from '#lib/endpoints';

// /email/templates/:key — per-endpoint server route (the /v1 surface, de-versioned).
const { PATCH, DELETE } = handlerFor('/email/templates/:key');

export { PATCH, DELETE };
