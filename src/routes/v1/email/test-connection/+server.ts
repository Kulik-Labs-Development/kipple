import { handlerFor } from '$lib/endpoints';

// /email/test-connection — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/email/test-connection');

export { POST };
