import { handlerFor } from '#lib/endpoints';

// /time/active — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/time/active');

export { GET };
