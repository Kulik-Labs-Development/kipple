import { handlerFor } from '#lib/endpoints';

// /contacts/:id/portal — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/contacts/:id/portal');

export { POST };
