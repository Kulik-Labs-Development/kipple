import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// The e2e parity suite runs serially against one Postgres database — see
// test/global-setup.ts (created on demand when DATABASE_URL's database
// does not exist yet).
export default defineConfig({
	plugins: [sveltekit()],
	test: {
		fileParallelism: false,
		testTimeout: 30000,
		hookTimeout: 60000,
		globalSetup: './test/global-setup.ts'
	}
});
