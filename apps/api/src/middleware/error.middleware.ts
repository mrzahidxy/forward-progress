import type { ErrorRequestHandler, RequestHandler } from 'express'

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Page not found.' })
}

export const handleApiError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error)
    return
  }
  if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    res.status(400).json({ error: 'Invalid request.' })
    return
  }
  console.error('API request failed.', { requestId: res.get('X-Request-Id') })
  res.status(500).json({ error: 'Something went wrong. Try again.' })
}
