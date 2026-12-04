import { handlerFor } from '$lib/endpoints';

// /rules/runs — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/rules/runs');

export { GET };
