import express, { Router } from 'express'
import { createAccountController } from '../controllers/account.controller.js'
import { createHabitController } from '../controllers/habit.controller.js'
import { createSessionController } from '../controllers/session.controller.js'
import type { Database } from '../db/index.js'
import { createApiRequestMiddleware } from '../middleware/api-request.middleware.js'
import { createRequireAccount } from '../middleware/auth.middleware.js'
import { handleApiError, notFound } from '../middleware/error.middleware.js'
import { createHabitService } from '../services/habit.service.js'
import { createSessionService } from '../services/session.service.js'
import { createSessionCookie } from '../utils/session-cookie.js'
import { createHabitRoutes } from './habit.routes.js'
import { createAccountRoutes } from './account.routes.js'
import { createSessionRoutes } from './session.routes.js'

export function createApiRouter(db: Database, { origin, secure, now }: { origin: string; secure: boolean; now?: () => Date }) {
  const router = Router()
  const sessions = createSessionService(db)
  const cookie = createSessionCookie(secure)
  const requireAccount = createRequireAccount(sessions, cookie)
  const sessionController = createSessionController(sessions, cookie)
  const accountController = createAccountController(sessions, cookie)
  const habitController = createHabitController(createHabitService(db), now)

  router.use(createApiRequestMiddleware(origin))
  router.use(express.json({ limit: '4kb' }))

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  router.get('/ready', async (_req, res) => {
    try {
      await db.checkReadiness()
      res.json({ status: 'ok' })
    } catch {
      res.status(503).json({ status: 'unavailable' })
    }
  })

  router.use('/accounts', createAccountRoutes(accountController))
  router.use('/session', createSessionRoutes(sessionController, requireAccount))
  router.use('/habits', createHabitRoutes(habitController, requireAccount))
  router.use(notFound)
  router.use(handleApiError)

  return router
}
