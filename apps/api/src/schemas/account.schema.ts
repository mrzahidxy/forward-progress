import { normalizeEmail, validEmail } from '../utils/password.js'
import { canonicalTimezone } from '../utils/timezone.js'

export function parseRegistration(body: unknown) {
  if (!body || typeof body !== 'object') return

  const fields = body as Record<string, unknown>
  const email = typeof fields.email === 'string' ? normalizeEmail(fields.email) : ''
  const password = fields.password
  const timezone = typeof fields.timezone === 'string' ? canonicalTimezone(fields.timezone) : undefined

  if (!validEmail(email) || typeof password !== 'string' || password.length < 12 || password.length > 128 || !timezone) return
  return { email, password, timezone }
}
