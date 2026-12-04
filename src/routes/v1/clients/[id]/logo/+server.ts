import { handlerFor } from '$lib/endpoints';

// /clients/:id/logo — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST, DELETE } = handlerFor('/clients/:id/logo');

export { GET, POST, DELETE };
