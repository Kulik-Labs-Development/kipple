import { handlerFor } from '#lib/endpoints';

// /me/profile — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/me/profile');

export { POST };
