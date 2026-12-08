import express from 'express'
import helmet from 'helmet'
import type { Database } from './db/index.js'
import { createApiRouter } from './routes/index.js'

export function createApp(db: Database, { origin, secure }: { origin: string; secure: boolean }) {
  const app = express()

  app.use(helmet({
    // SvelteKit supplies the page CSP and the nonce for its hydration script.
    contentSecurityPolicy: false,
    strictTransportSecurity: secure ? undefined : false,
  }))
  app.use('/api', createApiRouter(db, { origin, secure }))
  return app
}
