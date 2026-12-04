import { handlerFor } from '$lib/endpoints';

// /webhooks/deliveries — per-endpoint server route (the /v1 surface, de-versioned).
const { GET } = handlerFor('/webhooks/deliveries');

export { GET };
