import { handlerFor } from '#lib/endpoints';

// /keys/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { DELETE } = handlerFor('/keys/:id');

export { DELETE };
