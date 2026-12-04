import { handlerFor } from '$lib/endpoints';

// /tickets/:id/updates — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/tickets/:id/updates');

export { POST };
