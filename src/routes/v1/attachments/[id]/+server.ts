import { handlerFor } from '#lib/endpoints';

// /attachments/:id — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, DELETE } = handlerFor('/attachments/:id');

export { GET, DELETE };
