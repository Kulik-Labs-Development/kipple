import { handlerFor } from '#lib/endpoints';

// /email — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/email');

export { GET, POST };
