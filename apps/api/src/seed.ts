import { connectDatabase } from './db/index.js'
import { readSeedConfiguration } from './utils/seed-config.js'
import { hashPassword } from './utils/password.js'

const sampleHabits = [
  { title: 'Make room for reading', detail: 'Read for 20 minutes' },
  { title: 'Move my body', detail: 'A little movement that feels good' },
  { title: 'Take a quiet moment', detail: 'Five minutes to reset' },
]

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
      const titles = sampleHabits.map(habit => habit.title)
      const existing = await transaction.habit.findMany({
        where: { accountId: account.id, title: { in: titles } },
        select: { title: true },
      })
      const existingTitles = new Set(existing.map(habit => habit.title))
      const missing = sampleHabits.filter(habit => !existingTitles.has(habit.title))
      if (missing.length) {
        await transaction.habit.createMany({
          data: missing.map(habit => ({ ...habit, accountId: account.id })),
        })
      }
    })
    console.log(`Seeded demo account and sample habits for ${configuration.email}.`)
  } catch {
    console.error('Demo seeding failed. Check the local database and migrations.')
    process.exitCode = 1
  } finally {
    await db.$disconnect()
  }
}

await main()
