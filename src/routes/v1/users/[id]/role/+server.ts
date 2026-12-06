import { handlerFor } from '#lib/endpoints';

// /users/:id/role — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/users/:id/role');

export { POST };
