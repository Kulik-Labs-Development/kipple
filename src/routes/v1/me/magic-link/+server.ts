import { handlerFor } from '#lib/endpoints';

// /me/magic-link — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/me/magic-link');

export { POST };
