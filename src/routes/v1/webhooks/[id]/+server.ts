import { handlerFor } from '$lib/endpoints';

// /webhooks/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { PATCH, DELETE } = handlerFor('/webhooks/:id');

export { PATCH, DELETE };
