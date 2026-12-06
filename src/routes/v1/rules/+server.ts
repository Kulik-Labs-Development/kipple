import { handlerFor } from '#lib/endpoints';

// /rules — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/rules');

export { GET, POST };
