import { handlerFor } from '#lib/endpoints';

// /tickets/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, PATCH, DELETE } = handlerFor('/tickets/:id');

export { GET, PATCH, DELETE };
