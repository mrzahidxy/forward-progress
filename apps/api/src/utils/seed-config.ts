import { normalizeEmail, validEmail } from './password.js'
import { canonicalTimezone } from './timezone.js'

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

export function readSeedConfiguration(environment: NodeJS.ProcessEnv) {
  if (environment.NODE_ENV === 'production') throw new Error('Database seeding is disabled in production.')

  let database: URL
  try {
    database = new URL(environment.DATABASE_URL ?? '')
  } catch {
    throw new Error('Set DATABASE_URL to a local PostgreSQL database before seeding.')
  }
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || !loopbackHosts.has(database.hostname)) {
    throw new Error('Database seeding requires a loopback database URL.')
  }

  let origin: URL
  try {
    origin = new URL(environment.APP_ORIGIN ?? 'http://localhost:5173')
  } catch {
    throw new Error('Database seeding requires a local app origin.')
  }
  if (origin.protocol !== 'http:' || !loopbackHosts.has(origin.hostname) || origin.username || origin.password) {
    throw new Error('Database seeding requires a local app origin.')
  }

  const email = normalizeEmail(environment.SEED_EMAIL ?? '')
  if (!validEmail(email)) throw new Error('Set SEED_EMAIL to a valid demo email address.')

  const password = environment.SEED_PASSWORD ?? ''
  if (password.length < 12 || password.length > 128) throw new Error('SEED_PASSWORD must contain 12 to 128 characters.')

  const timezone = canonicalTimezone(environment.SEED_TIMEZONE ?? '')
  if (!timezone) throw new Error('Set SEED_TIMEZONE to a valid IANA timezone.')

  return { databaseUrl: database.href, email, password, timezone }
}
