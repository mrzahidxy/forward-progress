import type { Database } from '../db/index.js'
import type { Habit } from '../generated/prisma/client.js'
import { Prisma } from '../generated/prisma/client.js'
import type { HabitEntryWrite, HabitWrite } from '../schemas/habit.schema.js'

type HabitResult = Pick<Habit, 'id' | 'title' | 'detail' | 'status'>

const publicHabit = { id: true, title: true, detail: true, status: true } as const
const publicEntry = { status: true } as const

export function createHabitService(db: Database) {
  return {
    async listForAccount(accountId: string) {
      return db.habit.findMany({
        where: { accountId },
        select: publicHabit,
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
      })
    },
    async createForAccount(accountId: string, { title, detail }: HabitWrite): Promise<HabitResult> {
      return db.habit.create({ data: { accountId, title, detail }, select: publicHabit })
    },
    async updateForAccount(accountId: string, id: string, { title, detail }: HabitWrite): Promise<HabitResult | null> {
      try {
        return await db.habit.update({ where: { id, accountId }, data: { title, detail }, select: publicHabit })
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null
        throw error
      }
    },
    async setStatusForAccount(accountId: string, id: string, status: Habit['status']): Promise<HabitResult | null> {
      try {
        return await db.habit.update({ where: { id, accountId }, data: { status }, select: publicHabit })
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null
        throw error
      }
    },
    async todayForAccount(accountId: string, date: string) {
      const rows = await db.habit.findMany({
        where: { accountId, status: 'active' },
        select: { ...publicHabit, entries: { where: { date: new Date(`${date}T00:00:00Z`) }, select: publicEntry } },
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
      })
      return rows.map(({ entries, ...habit }) => ({ ...habit, entry: entries[0] ?? null }))
    },
    async historyForAccount(accountId: string, habitId: string) {
      const habit = await db.habit.findUnique({
        where: { id: habitId, accountId },
        select: { entries: { select: { date: true, status: true }, orderBy: { date: 'desc' } } },
      })
      if (!habit) return null
      return habit.entries.map(({ date, status }) => ({ date: date.toISOString().slice(0, 10), status }))
    },
    async saveEntryForAccount(accountId: string, habitId: string, input: HabitEntryWrite) {
      const habit = await db.habit.findUnique({ where: { id: habitId, accountId }, select: { id: true } })
      if (!habit) return { kind: 'missing' } as const

      const key = { habitId, date: new Date(`${input.date}T00:00:00Z`) }
      const entry = await db.habitEntry.upsert({
        where: { habitId_date: key },
        create: { ...key, status: input.status },
        update: { status: input.status },
        select: publicEntry,
      })
      return { kind: 'saved', entry } as const
    },
  }
}
