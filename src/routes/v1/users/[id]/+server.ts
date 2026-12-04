import { handlerFor } from '$lib/endpoints';

// /users/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { PATCH, DELETE } = handlerFor('/users/:id');

export { PATCH, DELETE };
