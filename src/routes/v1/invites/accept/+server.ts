import { handlerFor } from '#lib/endpoints';

// /invites/accept — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/invites/accept');

export { GET, POST };
