import { handlerFor } from '$lib/endpoints';

// /uploads — per-endpoint server route (the /v1 surface, de-versioned).
const { POST, OPTIONS } = handlerFor('/uploads');

export { POST, OPTIONS };
