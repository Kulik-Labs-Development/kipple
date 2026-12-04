import { handlerFor } from '$lib/endpoints';

// /portal/self-register — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/portal/self-register');

export { POST };
