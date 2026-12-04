import { handlerFor } from '$lib/endpoints';

// /tickets — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/tickets');

export { GET, POST };
