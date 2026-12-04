import { handlerFor } from '$lib/endpoints';

// /rules/test — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/rules/test');

export { POST };
