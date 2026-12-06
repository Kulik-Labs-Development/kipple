import { handlerFor } from '#lib/endpoints';

// /instance/uploads — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/instance/uploads');

export { GET, POST };
