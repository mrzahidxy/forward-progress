import { createServer, type Server } from 'node:http'
import type { Express } from 'express'
import { createApp } from './app.js'
import { connectDatabase, databaseUrl } from './db/index.js'

export type MountWeb = (options: {
  app: Express
  server: Server
  origin: URL
  production: boolean
}) => Promise<(() => Promise<void>) | void>

export async function startServer({ production, mountWeb }: { production: boolean; mountWeb?: MountWeb }) {
  const port = Number(process.env.PORT ?? (mountWeb ? 5173 : 3001))
  const origin = new URL(process.env.APP_ORIGIN ?? `http://localhost:${port}`)
  if (production && origin.protocol !== 'https:') throw new Error('Production requires an HTTPS APP_ORIGIN.')
  if (!production && !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) {
    throw new Error('The development server requires a loopback APP_ORIGIN.')
  }
  if (production) process.env.NODE_ENV = 'production'

  const db = connectDatabase(databaseUrl(), {
    statement_timeout: 5_000,
    query_timeout: 6_000,
  })
  const app = createApp(db, { origin: origin.origin, secure: production })
  if (production && mountWeb) app.set('trust proxy', 'loopback')
  const server = createServer(app)
  const closeWeb = await mountWeb?.({ app, server, origin, production })
  const host = production ? process.env.HOST ?? '127.0.0.1' : 'localhost'
  server.listen(port, host, () => console.log(`Forward listening on ${host}:${port}`))

  let shuttingDown = false
  async function shutdown() {
    if (shuttingDown) return
    shuttingDown = true

    const deadline = setTimeout(() => {
      console.error('Forward shutdown exceeded 15 seconds.')
      process.exit(1)
    }, 15_000).unref()

    try {
      const httpClosed = new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve())
      })
      const results = await Promise.allSettled([httpClosed, closeWeb?.()])
      await db.$disconnect()
      if (results.some(result => result.status === 'rejected')) throw new Error('Server cleanup failed.')
      clearTimeout(deadline)
    } catch {
      console.error('Forward could not complete a clean shutdown.')
      process.exitCode = 1
    } finally {
      process.off('SIGINT', shutdown)
      process.off('SIGTERM', shutdown)
    }
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
