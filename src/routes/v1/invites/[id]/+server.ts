import { handlerFor } from '$lib/endpoints';

// /invites/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { DELETE } = handlerFor('/invites/:id');

export { DELETE };
