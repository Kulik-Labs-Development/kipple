import { handlerFor } from '$lib/endpoints';

// /email/templates/preview — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/email/templates/preview');

export { POST };
