import { handlerFor } from '$lib/endpoints';

// /time/entries — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/time/entries');

export { POST };
