import { handlerFor } from '$lib/endpoints';

// /openapi.json — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/openapi.json');

export { GET };
