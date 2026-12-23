import type { Request } from 'express'
import { isHabitId, parseHabitEntryWrite, parseHabitStatus, validateHabitWrite } from '../schemas/habit.schema.js'
import type { createHabitService } from '../services/habit.service.js'
import type { AuthenticatedResponse } from '../types/http.js'
import { accountLocalDate } from '../utils/timezone.js'

const invalidHabit = { error: 'Enter a single-line title of 1 to 80 characters and optional detail of up to 500 characters. Remove any null characters.' }

export function createHabitController(habits: ReturnType<typeof createHabitService>, now = () => new Date()) {
  return {
    async list(req: Request, res: AuthenticatedResponse) {
      const { account } = res.locals
      const list = await habits.listForAccount(account.id)
      res.json(req.query.include === 'account' ? { account, habits: list } : { habits: list })
    },
    async today(_req: Request, res: AuthenticatedResponse) {
      const { account } = res.locals
      const date = accountLocalDate(now(), account.timezone)
      res.json({ account, date, habits: await habits.todayForAccount(account.id, date) })
    },
    async history(req: Request, res: AuthenticatedResponse): Promise<void> {
      const { id } = req.params
      if (!isHabitId(id)) {
        res.status(400).json({ error: 'Select a habit with a valid ID.' })
        return
      }
      const entries = await habits.historyForAccount(res.locals.account.id, id)
      if (!entries) {
        res.status(404).json({ error: 'Habit not found.' })
        return
      }
      res.json({ entries })
    },
    async correctEntry(req: Request, res: AuthenticatedResponse): Promise<void> {
      const { id, date } = req.params
      const input = parseHabitEntryWrite({ date, status: req.body?.status })
      if (!isHabitId(id) || !input) {
        res.status(400).json({ error: 'Select a valid habit, date, and status.' })
        return
      }
      const { account } = res.locals
      if (input.date > accountLocalDate(now(), account.timezone)) {
        res.status(400).json({ error: 'Future dates cannot be changed.' })
        return
      }
      const result = await habits.saveEntryForAccount(account.id, id, input)
      if (result.kind === 'missing') {
        res.status(404).json({ error: 'Habit not found.' })
        return
      }
      res.json({ entry: result.entry })
    },
    async logToday(req: Request, res: AuthenticatedResponse): Promise<void> {
      const { id } = req.params
      const input = parseHabitEntryWrite(req.body)
      if (!isHabitId(id) || !input) {
        res.status(400).json({ error: 'Select a valid habit, date, and status.' })
        return
      }

      const { account } = res.locals
      if (input.date !== accountLocalDate(now(), account.timezone)) {
        res.status(409).json({ code: 'DAY_CHANGED', error: 'A new day has started. Review Today before saving.' })
        return
      }

      const result = await habits.saveEntryForAccount(account.id, id, input)
      switch (result.kind) {
        case 'saved':
          res.json({ entry: result.entry })
          return
        case 'missing':
          res.status(404).json({ error: 'Habit not found.' })
          return
      }
    },
    async create(req: Request, res: AuthenticatedResponse): Promise<void> {
      const input = validateHabitWrite(req.body).value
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

      const input = validateHabitWrite(req.body).value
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
    async setStatus(req: Request, res: AuthenticatedResponse): Promise<void> {
      const { id } = req.params
      const status = parseHabitStatus(req.body?.status)
      if (!isHabitId(id) || !status) {
        res.status(400).json({ error: 'Select a valid habit status.' })
        return
      }

      const habit = await habits.setStatusForAccount(res.locals.account.id, id, status)
      if (!habit) {
        res.status(404).json({ error: 'Habit not found.' })
        return
      }
      res.json({ habit })
    },
  }
}
