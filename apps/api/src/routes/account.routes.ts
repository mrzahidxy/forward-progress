import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { createAccountController } from '../controllers/account.controller.js'

export function createAccountRoutes(controller: ReturnType<typeof createAccountController>) {
  const router = Router()
  const registrationLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 12,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many registration attempts. Try again in 15 minutes.' },
  })

  router.post('/', registrationLimit, controller.register)
  return router
}
