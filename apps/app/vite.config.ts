import { sveltekit } from '@sveltejs/kit/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [sveltekit(), tailwindcss()],
  ssr: {
    // better-auth (ESM, bundled by vite) declares its own zod 4; our code and
    // @kipple/shared use zod 3. If 'zod' stays external, the built server
    // resolves a single app-level zod 3 for every import and better-auth's
    // zod-4-only schema API (.loose()) crashes at module load. Bundling
    // 'zod' keeps each import site's pnpm-resolved copy (3.25.x and 4.5.x)
    // as separate inlined modules — the same isolation the unbundled node
    // runtime gave the old fastify app.
    noExternal: ['zod'],
  },
})
