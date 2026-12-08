import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'

export function createApiRequestMiddleware(origin: string): RequestHandler {
  return (req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Request-Id': randomUUID() })
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('origin') !== origin) {
      res.status(403).json({ error: 'Request origin is not allowed.' })
      return
    }

    next()
  }
}
