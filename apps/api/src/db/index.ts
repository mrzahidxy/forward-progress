import { PrismaPg } from '@prisma/adapter-pg'
import { escapeIdentifier, type PoolConfig } from 'pg'
import { Prisma, PrismaClient } from '../generated/prisma/client.js'

export function connectDatabase(
  connectionString: string,
  queryLimits: Pick<PoolConfig, 'statement_timeout' | 'query_timeout'> = {},
) {
  const schema = new URL(connectionString).searchParams.get('schema') ?? 'public'
  const adapter = new PrismaPg(
    { connectionString, connectionTimeoutMillis: 10_000, ...queryLimits },
    { schema, onPoolError: () => console.error('A background database connection failed.') },
  )
  const db = new PrismaClient({ adapter })
  const namespace = Prisma.raw(escapeIdentifier(schema))

  return db.$extends({
    client: {
      async checkReadiness() {
        await db.$queryRaw`
          select 1 from ${namespace}.accounts, ${namespace}.sessions, ${namespace}.habits limit 0
        `
      },
    },
  })
}

export type Database = ReturnType<typeof connectDatabase>

export function databaseUrl() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.')
  return process.env.DATABASE_URL
}
