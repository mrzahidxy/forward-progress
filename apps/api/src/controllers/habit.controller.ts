import type { Request } from 'express'
import type { createHabitService } from '../services/habit.service.js'
import type { AuthenticatedResponse } from '../types/http.js'

export function createHabitController(habits: ReturnType<typeof createHabitService>) {
  return {
    async list(req: Request, res: AuthenticatedResponse) {
      const { account } = res.locals
      const list = await habits.listForAccount(account.id)
      res.json(req.query.include === 'account' ? { account, habits: list } : { habits: list })
    },
  }
}
