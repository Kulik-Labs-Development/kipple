import { handlerFor } from '$lib/endpoints';

// /notifications/read — per-endpoint server route (the /v1 surface, de-versioned).
const { POST } = handlerFor('/notifications/read');

export { POST };
