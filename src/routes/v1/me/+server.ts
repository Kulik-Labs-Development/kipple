import { handlerFor } from '$lib/endpoints';

// /me — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/me');

export { GET };
