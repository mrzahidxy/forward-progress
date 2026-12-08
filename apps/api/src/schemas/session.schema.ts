import { normalizeEmail, validEmail } from '../utils/password.js'

export function parseSignIn(body: unknown) {
  if (!body || typeof body !== 'object' || !('email' in body) || !('password' in body)) return

  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''
  const { password } = body
  if (!validEmail(email) || typeof password !== 'string' || password.length < 12 || password.length > 128) return

  return { email, password }
}
