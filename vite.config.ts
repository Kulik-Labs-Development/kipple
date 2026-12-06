import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			// The whole product in one app: the UI routes at the root
			// (/login, /, /tickets/[id]) and the REST API server routes
			// under /v1/**. adapter-node keeps the deploy shape of the old
			// fastify container: one `node build/index.js` entry.
			preprocess: vitePreprocess(),
			adapter: adapter(),
			// The legacy fastify app had no cross-origin form guard, and
			// kit's default (https origin + empty trustedOrigins) 403s
			// same-origin form POSTs on plain-HTTP self-hosted deployments
			// (multipart uploads included). Restoring legacy parity: no
			// form-CSRF check. ('*' is the kit 3 special value — it
			// disables the origin check entirely.)
			csrf: { trustedOrigins: ['*'] }
		}),
		tailwindcss()
	],
	ssr: {
		// better-auth (ESM, bundled by vite) uses zod-4-only schema APIs
		// (.loose()); bundling 'zod' inlines the app's single zod 4 copy
		// into the server build so every import site resolves one shared module.
		noExternal: ['zod']
	}
});
