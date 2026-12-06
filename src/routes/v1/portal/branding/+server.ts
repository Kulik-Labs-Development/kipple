import { handlerFor } from '#lib/endpoints';

// /portal/branding — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/portal/branding');

export { POST };
