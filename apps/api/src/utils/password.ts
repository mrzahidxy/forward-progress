import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const fallback = `${'00'.repeat(16)}:${'00'.repeat(64)}`

function derive(password: string, salt: Buffer, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, length, options, (error, hash) => {
      if (error) reject(error)
      else resolve(hash)
    })
  })
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

export function validEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const hash = await derive(password, salt, 64)
  return `${salt.toString('hex')}:${hash.toString('hex')}`
}

export async function verifyPassword(password: string, storedHash = fallback) {
  const [salt, hex] = storedHash.split(':')
  const expected = Buffer.from(hex, 'hex')
  const hash = await derive(password, Buffer.from(salt, 'hex'), expected.length)
  return timingSafeEqual(hash, expected)
}
