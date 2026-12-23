import { connectDatabase } from './db/index.js'
import { readSeedConfiguration } from './utils/seed-config.js'
import { hashPassword } from './utils/password.js'
import { accountLocalDate } from './utils/timezone.js'

const sampleHabits = [
  { title: 'Make room for reading', detail: 'Read for 20 minutes', status: 'active' },
  { title: 'Move my body', detail: 'A little movement that feels good', status: 'active' },
  { title: 'Take a quiet moment', detail: 'Five minutes to reset', status: 'active' },
  { title: 'Practice guitar', detail: 'Play a song or a few chords', status: 'paused' },
  { title: 'Plan a new recipe', detail: 'Try one idea from a cookbook', status: 'archived' },
] as const

const sampleEntries = [
  { title: 'Make room for reading', daysAgo: 1, status: 'completed' },
  { title: 'Make room for reading', daysAgo: 2, status: 'completed' },
  { title: 'Make room for reading', daysAgo: 3, status: 'skipped' },
  { title: 'Move my body', daysAgo: 1, status: 'skipped' },
  { title: 'Move my body', daysAgo: 2, status: 'completed' },
  { title: 'Practice guitar', daysAgo: 4, status: 'completed' },
  { title: 'Plan a new recipe', daysAgo: 5, status: 'completed' },
] as const

function dateDaysBefore(today: string, daysAgo: number) {
  const date = new Date(`${today}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() - daysAgo)
  return date
}

async function main() {
  let configuration: ReturnType<typeof readSeedConfiguration>
  try {
    configuration = readSeedConfiguration(process.env)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Database seeding configuration is invalid.')
    process.exitCode = 1
    return
  }

  const db = connectDatabase(configuration.databaseUrl, { statement_timeout: 5_000, query_timeout: 6_000 })
  try {
    const passwordHash = await hashPassword(configuration.password)
    await db.$transaction(async transaction => {
      const account = await transaction.account.upsert({
        where: { email: configuration.email },
        create: { email: configuration.email, passwordHash, timezone: configuration.timezone },
        update: { passwordHash, timezone: configuration.timezone },
        select: { id: true },
      })
      const habitsByTitle = new Map<string, string>()
      for (const fixture of sampleHabits) {
        const existing = await transaction.habit.findFirst({
          where: { accountId: account.id, title: fixture.title },
          select: { id: true },
        })
        const habit = existing
          ? await transaction.habit.update({
            where: { id: existing.id },
            data: { detail: fixture.detail, status: fixture.status },
            select: { id: true },
          })
          : await transaction.habit.create({
            data: { ...fixture, accountId: account.id },
            select: { id: true },
          })
        habitsByTitle.set(fixture.title, habit.id)
      }

      const today = accountLocalDate(new Date(), configuration.timezone)
      const sampleHabitIds = [...habitsByTitle.values()]
      await transaction.habitEntry.deleteMany({ where: { habitId: { in: sampleHabitIds } } })
      await transaction.habitEntry.createMany({
        data: sampleEntries.map(fixture => ({
          habitId: habitsByTitle.get(fixture.title)!,
          date: dateDaysBefore(today, fixture.daysAgo),
          status: fixture.status,
        })),
      })
    })
    console.log(`Seeded demo account, habits, and recent entries for ${configuration.email}.`)
  } catch {
    console.error('Demo seeding failed. Check the local database and migrations.')
    process.exitCode = 1
  } finally {
    await db.$disconnect()
  }
}

await main()
