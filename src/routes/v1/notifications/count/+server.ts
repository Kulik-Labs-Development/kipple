import { handlerFor } from '#lib/endpoints';

// /notifications/count — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/notifications/count');

export { GET };
