import { handlerFor } from '#lib/endpoints';

// /instance/invites — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/instance/invites');

export { GET, POST };
