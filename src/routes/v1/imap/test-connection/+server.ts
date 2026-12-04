import { handlerFor } from '$lib/endpoints';

// /imap/test-connection — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/imap/test-connection');

export { POST };
