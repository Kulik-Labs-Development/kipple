import { handlerFor } from '$lib/endpoints';

// /setup/status — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/setup/status');

export { GET };
