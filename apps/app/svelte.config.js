import adapter from '@sveltejs/adapter-node'
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    // Single Node process serving both the UI (M2+) and the REST API at
    // /v1/... (M1). adapter-node keeps the deploy shape of the old
    // fastify container: one `node build/index.js` entry.
    adapter: adapter(),
    // House layout: the app source sits in src/ (mirroring @kipple/api),
    // so $lib maps to src/ instead of the default src/lib. files.lib is
    // the supported knob — it drives both the vite alias and the
    // generated tsconfig paths.
    files: {
      lib: 'src',
    },
  },
}

export default config
