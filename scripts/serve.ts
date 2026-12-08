import { mountWeb, webRoot } from '../apps/web/server.ts'

const production = process.argv.includes('--production')
// SvelteKit uses the working directory to resolve its development error page.
if (!production) process.chdir(webRoot)

const { startServer }: typeof import('../apps/api/src/server.ts') = production
  ? await import(new URL('../apps/api/build/server.js', import.meta.url).href)
  : await import('../apps/api/src/server.ts')

await startServer({ production, mountWeb })
