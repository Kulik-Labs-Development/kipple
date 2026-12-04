import { handlerFor } from '$lib/endpoints';

// /imap — per-endpoint server route (the /v1 surface, de-versioned).
const { GET, POST } = handlerFor('/imap');

export { GET, POST };
