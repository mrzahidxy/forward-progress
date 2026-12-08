import adapter from '@sveltejs/adapter-node'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  server: { watch: { ignored: ['**/build/**'] } },
  plugins: [sveltekit({
    adapter: adapter({ envPrefix: 'FORWARD_KIT_' }),
    serviceWorker: { register: false },
    csp: {
      directives: {
        'default-src': ['self'],
        'script-src': ['self'],
        'style-src': ['self', 'unsafe-inline'],
        'object-src': ['none'],
        'frame-ancestors': ['none'],
        'base-uri': ['self'],
        'form-action': ['self'],
      },
    },
  })],
})
