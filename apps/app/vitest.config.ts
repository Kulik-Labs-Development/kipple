import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vitest/config'

// The e2e parity suite (ported from @kipple/api) runs serially against its
// own Postgres database — see test/global-setup.ts (created on demand as
// `<DATABASE_URL db>_app` so it never races @kipple/api's suite on the
// shared CI instance).
export default defineConfig({
  plugins: [sveltekit()],
  test: {
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
    globalSetup: './test/global-setup.ts',
  },
})
