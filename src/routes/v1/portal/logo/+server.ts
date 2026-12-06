import { handlerFor } from '#lib/endpoints';

// /portal/logo — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/portal/logo');

export { GET };
