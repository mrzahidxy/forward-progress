import { Router, type ErrorRequestHandler, type NextFunction, type Request } from 'express'
import type { createHabitController } from '../controllers/habit.controller.js'
import type { RequireAccount } from '../middleware/auth.middleware.js'
import type { AuthenticatedResponse } from '../types/http.js'

function requireExpectedAccount(req: Request, res: AuthenticatedResponse, next: NextFunction) {
  const expectedAccountId = req.get('X-Expected-Account-Id')
  if (expectedAccountId !== undefined && expectedAccountId !== res.locals.account.id) {
    res.status(409).json({ error: 'The signed-in account changed. Review your habits before saving.' })
    return
  }
  next()
}

const handleMalformedHabitId: ErrorRequestHandler = (error, req, res, next) => {
  if (req.method === 'PUT' && error instanceof URIError && 'status' in error && error.status === 400) {
    res.status(400).json({ error: 'Select a habit with a valid ID.' })
    return
  }
  next(error)
}

export function createHabitRoutes(controller: ReturnType<typeof createHabitController>, requireAccount: RequireAccount) {
  const router = Router()
  router.get('/', requireAccount, controller.list)
  router.get('/today', requireAccount, controller.today)
  router.get('/:id/entries', requireAccount, controller.history)
  router.put('/:id/entries/:date', requireAccount, requireExpectedAccount, controller.correctEntry)
  router.post('/', requireAccount, requireExpectedAccount, controller.create)
  router.put('/:id', requireAccount, requireExpectedAccount, controller.update)
  router.put('/:id/status', requireAccount, requireExpectedAccount, controller.setStatus)
  router.put('/:id/today', requireAccount, requireExpectedAccount, controller.logToday)
  router.use(handleMalformedHabitId)
  return router
}
