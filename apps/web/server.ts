import type { RequestListener } from 'node:http'
import { fileURLToPath } from 'node:url'
import type { MountWeb } from '../api/src/server.js'

export const webRoot = fileURLToPath(new URL('.', import.meta.url))

export const mountWeb: MountWeb = async ({ app, server, origin, production }) => {
  if (production) {
    process.env.FORWARD_KIT_ORIGIN = origin.origin
    const { handler }: { handler: RequestListener } = await import(new URL('./build/handler.js', import.meta.url).href)
    app.use(handler)
    return
  }

  const { createServer } = await import('vite')
  const vite = await createServer({
    root: webRoot,
    appType: 'custom',
    server: { middlewareMode: true, ws: { server } },
  })
  app.use(vite.middlewares)
  return () => vite.close()
}
