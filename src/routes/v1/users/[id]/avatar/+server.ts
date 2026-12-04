import { handlerFor } from '$lib/endpoints';

// /users/:id/avatar — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/users/:id/avatar');

export { GET };
