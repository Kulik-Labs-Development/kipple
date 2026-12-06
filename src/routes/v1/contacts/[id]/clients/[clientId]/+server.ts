import { handlerFor } from '#lib/endpoints';

// /contacts/:id/clients/:clientId — per-endpoint server route (the /v1 surface, de-versioned).
const { DELETE } = handlerFor('/contacts/:id/clients/:clientId');

export { DELETE };
