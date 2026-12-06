import { handlerFor } from '#lib/endpoints';

// /uploads/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, PATCH, DELETE } = handlerFor('/uploads/:id');

export { GET, PATCH, DELETE };
