import { handlerFor } from '$lib/endpoints';

// /time — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/time');

export { GET };
