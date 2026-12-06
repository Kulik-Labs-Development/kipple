import { handlerFor } from '#lib/endpoints';

// /users — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/users');

export { GET, POST };
