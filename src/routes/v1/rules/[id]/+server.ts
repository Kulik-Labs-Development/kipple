import { handlerFor } from '#lib/endpoints';

// /rules/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { PATCH, DELETE } = handlerFor('/rules/:id');

export { PATCH, DELETE };
