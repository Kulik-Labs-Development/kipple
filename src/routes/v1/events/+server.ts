import { handlerFor } from '$lib/endpoints';

// /events — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/events');

export { GET };
