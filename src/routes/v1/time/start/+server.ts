import { handlerFor } from '#lib/endpoints';

// /time/start — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/time/start');

export { POST };
