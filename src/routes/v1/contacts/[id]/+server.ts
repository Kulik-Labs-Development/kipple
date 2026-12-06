import { handlerFor } from '#lib/endpoints';

// /contacts/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, PATCH } = handlerFor('/contacts/:id');

export { GET, PATCH };
