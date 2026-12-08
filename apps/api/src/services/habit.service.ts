import type { Database } from '../db/index.js'

export function createHabitService(db: Database) {
  return {
    async listForAccount(accountId: string) {
      return db.habit.findMany({
        where: { accountId },
        select: { id: true, title: true, detail: true },
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
      })
    },
  }
}
