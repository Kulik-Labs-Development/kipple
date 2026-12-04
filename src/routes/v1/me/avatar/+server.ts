import { handlerFor } from '$lib/endpoints';

// /me/avatar — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST, DELETE } = handlerFor('/me/avatar');

export { GET, POST, DELETE };
