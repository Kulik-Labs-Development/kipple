import { handlerFor } from '$lib/endpoints';

// /preferences — per-endpoint server route (the /v1 surface, de-versioned).
const { PATCH } = handlerFor('/preferences');

export { PATCH };
