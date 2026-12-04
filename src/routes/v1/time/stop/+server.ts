import { handlerFor } from '$lib/endpoints';

// /time/stop — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/time/stop');

export { POST };
