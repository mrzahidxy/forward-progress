import { Router } from 'express'
import type { createHabitController } from '../controllers/habit.controller.js'
import type { RequireAccount } from '../middleware/auth.middleware.js'

export function createHabitRoutes(controller: ReturnType<typeof createHabitController>, requireAccount: RequireAccount) {
  const router = Router()
  router.get('/', requireAccount, controller.list)
  return router
}
