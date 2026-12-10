import type { Request } from 'express'
import { isHabitId, parseHabitWrite } from '../schemas/habit.schema.js'
import type { createHabitService } from '../services/habit.service.js'
import type { AuthenticatedResponse } from '../types/http.js'

const invalidHabit = { error: 'Enter a single-line title of 1 to 80 characters and optional detail of up to 500 characters. Remove any null characters.' }

export function createHabitController(habits: ReturnType<typeof createHabitService>) {
  return {
    async list(req: Request, res: AuthenticatedResponse) {
      const { account } = res.locals
      const list = await habits.listForAccount(account.id)
      res.json(req.query.include === 'account' ? { account, habits: list } : { habits: list })
    },
    async create(req: Request, res: AuthenticatedResponse): Promise<void> {
      const input = parseHabitWrite(req.body)
      if (!input) {
        res.status(400).json(invalidHabit)
        return
      }

      const habit = await habits.createForAccount(res.locals.account.id, input)
      res.status(201).json({ habit })
    },
    async update(req: Request, res: AuthenticatedResponse): Promise<void> {
      const { id } = req.params
      if (!isHabitId(id)) {
        res.status(400).json({ error: 'Select a habit with a valid ID.' })
        return
      }

      const input = parseHabitWrite(req.body)
      if (!input) {
        res.status(400).json(invalidHabit)
        return
      }

      const habit = await habits.updateForAccount(res.locals.account.id, id, input)
      if (!habit) {
        res.status(404).json({ error: 'Habit not found.' })
        return
      }

      res.status(200).json({ habit })
    },
  }
}
