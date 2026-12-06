import { handlerFor } from '#lib/endpoints';

// /clients/:clientId/contacts — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/clients/:clientId/contacts');

export { GET, POST };
