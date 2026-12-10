import type { Database } from '../db/index.js'
import type { Habit } from '../generated/prisma/client.js'
import { Prisma } from '../generated/prisma/client.js'
import type { HabitWrite } from '../schemas/habit.schema.js'

type HabitResult = Pick<Habit, 'id' | 'title' | 'detail'>

const publicHabit = { id: true, title: true, detail: true } as const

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
  }
}
