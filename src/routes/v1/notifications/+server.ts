import { handlerFor } from '$lib/endpoints';

// /notifications — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/notifications');

export { GET };
