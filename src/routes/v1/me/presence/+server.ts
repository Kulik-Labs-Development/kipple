import { handlerFor } from '#lib/endpoints';

// /me/presence — per-endpoint server route (the /v1 surface, de-versioned).
const { PATCH } = handlerFor('/me/presence');

export { PATCH };
