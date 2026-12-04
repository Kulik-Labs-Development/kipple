import { handlerFor } from '$lib/endpoints';

// /email/templates — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/email/templates');

export { GET, POST };
