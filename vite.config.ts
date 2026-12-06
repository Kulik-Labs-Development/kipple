import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit(), tailwindcss()],
	ssr: {
		// better-auth (ESM, bundled by vite) uses zod-4-only schema APIs
		// (.loose()); bundling 'zod' inlines the app's single zod 4 copy
		// into the server build so every import site resolves one shared module.
		noExternal: ['zod']
	}
});
