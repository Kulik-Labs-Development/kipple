import { handlerFor } from '$lib/endpoints';

// /contacts/:id/clients — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/contacts/:id/clients');

export { POST };
