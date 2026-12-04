import { handlerFor } from '$lib/endpoints';

// /instance/defaults — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/instance/defaults');

export { GET, POST };
