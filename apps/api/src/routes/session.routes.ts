import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { createSessionController } from '../controllers/session.controller.js'
import type { RequireAccount } from '../middleware/auth.middleware.js'

export function createSessionRoutes(controller: ReturnType<typeof createSessionController>, requireAccount: RequireAccount) {
  const router = Router()
  const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 12,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
  })

  router.post('/', loginLimit, controller.signIn)
  router.get('/', requireAccount, controller.getSession)
  router.delete('/', controller.signOut)
  return router
}
