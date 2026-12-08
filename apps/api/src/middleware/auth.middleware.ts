import type { NextFunction, Request } from 'express'
import type { createSessionService } from '../services/session.service.js'
import type { AuthenticatedResponse } from '../types/http.js'
import type { createSessionCookie } from '../utils/session-cookie.js'

export type RequireAccount = (req: Request, res: AuthenticatedResponse, next: NextFunction) => Promise<void>

export function createRequireAccount(
  sessions: ReturnType<typeof createSessionService>,
  cookie: ReturnType<typeof createSessionCookie>,
): RequireAccount {
  return async (req, res, next) => {
    const account = await sessions.findAccount(cookie.read(req))
    if (!account) {
      res.status(401).json({ error: 'Sign in to continue.' })
      return
    }

    res.locals.account = account
    next()
  }
}
