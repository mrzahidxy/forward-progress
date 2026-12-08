import { createHash, randomBytes } from 'node:crypto'
import type { Database } from '../db/index.js'
import type { Account } from '../generated/prisma/client.js'
import { hashPassword, verifyPassword } from '../utils/password.js'

export const sessionLifetime = 7 * 24 * 60 * 60 * 1000
export type SessionAccount = Pick<Account, 'id' | 'email' | 'timezone'>

const publicAccount = { id: true, email: true, timezone: true } as const

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function existingTokenHash(token: string | undefined) {
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? hashToken(token) : undefined
}

export function createSessionService(db: Database) {
  async function findAccount(token: string | undefined): Promise<SessionAccount | undefined> {
    const tokenHash = existingTokenHash(token)
    if (!tokenHash) return undefined
    const session = await db.session.findUnique({
      where: { tokenHash, expiresAt: { gt: new Date() } },
      select: { account: { select: publicAccount } },
    })
    return session?.account
  }

  async function signIn(email: string, password: string, previousToken: string | undefined) {
    const record = await db.account.findUnique({
      where: { email },
      select: { ...publicAccount, passwordHash: true },
    })
    if (!await verifyPassword(password, record?.passwordHash) || !record) return undefined

    const { passwordHash: _passwordHash, ...account } = record
    const previousHash = existingTokenHash(previousToken)
    const token = randomBytes(32).toString('base64url')
    const now = new Date()
    await db.$transaction([
      ...(previousHash ? [db.session.deleteMany({ where: { tokenHash: previousHash } })] : []),
      db.session.deleteMany({ where: { accountId: account.id, expiresAt: { lte: now } } }),
      db.session.create({
        data: {
          tokenHash: hashToken(token),
          accountId: account.id,
          expiresAt: new Date(now.getTime() + sessionLifetime),
        },
      }),
    ])
    return { account, token }
  }

  async function register(email: string, password: string, timezone: string) {
    const passwordHash = await hashPassword(password)
    const token = randomBytes(32).toString('base64url')
    const now = new Date()
    const account = await db.$transaction(async transaction => {
      const created = await transaction.account.create({
        data: { email, passwordHash, timezone },
        select: publicAccount,
      })
      await transaction.session.create({
        data: {
          tokenHash: hashToken(token),
          accountId: created.id,
          expiresAt: new Date(now.getTime() + sessionLifetime),
        },
      })
      return created
    })
    return { account, token }
  }

  async function revoke(token: string | undefined) {
    const tokenHash = existingTokenHash(token)
    if (tokenHash) await db.session.deleteMany({ where: { tokenHash } })
  }

  return { findAccount, signIn, register, revoke }
}
