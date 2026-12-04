import { handlerFor } from '$lib/endpoints';

// /sla/policies/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { PATCH, DELETE } = handlerFor('/sla/policies/:id');

export { PATCH, DELETE };
