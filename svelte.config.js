import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		// The whole product in one app: the UI routes at the root
		// (/login, /, /tickets/[id]) and the REST API server routes under
		// /v1/**. adapter-node keeps the deploy shape of the old fastify
		// container: one `node build/index.js` entry.
		adapter: adapter()
	}
};

export default config;
