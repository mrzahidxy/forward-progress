import type { Request, Response } from 'express'
import { parseRegistration } from '../schemas/account.schema.js'
import type { createSessionService } from '../services/session.service.js'
import { sessionLifetime } from '../services/session.service.js'
import type { createSessionCookie } from '../utils/session-cookie.js'

function isUniqueConstraintError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

export function createAccountController(
  sessions: ReturnType<typeof createSessionService>,
  cookie: ReturnType<typeof createSessionCookie>,
) {
  return {
    async register(req: Request, res: Response) {
      const details = parseRegistration(req.body)
      if (!details) {
        res.status(400).json({ error: 'Enter a valid email, a password of 12 to 128 characters, and a valid timezone.' })
        return
      }

      try {
        const session = await sessions.register(details.email, details.password, details.timezone)
        cookie.set(res, session.token, sessionLifetime)
        res.status(201).json({ account: session.account })
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          res.status(409).json({ error: 'Unable to create an account with these details.' })
          return
        }
        throw error
      }
    },
  }
}
