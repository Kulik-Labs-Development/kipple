import { handlerFor } from '$lib/endpoints';

// /clients/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, PATCH, DELETE } = handlerFor('/clients/:id');

export { GET, PATCH, DELETE };
