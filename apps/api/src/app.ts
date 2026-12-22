import express from 'express'
import helmet from 'helmet'
import type { Database } from './db/index.js'
import { createApiRouter } from './routes/index.js'

export function createApp(db: Database, options: { origin: string; secure: boolean; now?: () => Date }) {
  const app = express()

  app.use(helmet({
    // SvelteKit supplies the page CSP and the nonce for its hydration script.
    contentSecurityPolicy: false,
    strictTransportSecurity: options.secure ? undefined : false,
  }))
  app.use('/api', createApiRouter(db, options))
  return app
}
