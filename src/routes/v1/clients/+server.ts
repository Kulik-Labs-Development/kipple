import { handlerFor } from '#lib/endpoints';

// /clients — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/clients');

export { GET, POST };
