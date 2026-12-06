import { handlerFor } from '#lib/endpoints';

// /keys — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/keys');

export { GET, POST };
