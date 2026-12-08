import type { Request, Response } from 'express'
import { parseSignIn } from '../schemas/session.schema.js'
import { sessionLifetime, type createSessionService } from '../services/session.service.js'
import type { AuthenticatedResponse } from '../types/http.js'
import type { createSessionCookie } from '../utils/session-cookie.js'

export function createSessionController(
  sessions: ReturnType<typeof createSessionService>,
  cookie: ReturnType<typeof createSessionCookie>,
) {
  return {
    async signIn(req: Request, res: Response) {
      const credentials = parseSignIn(req.body)
      if (!credentials) {
        res.status(400).json({ error: 'Enter your email address and password.' })
        return
      }

      const session = await sessions.signIn(credentials.email, credentials.password, cookie.read(req))
      if (!session) {
        res.status(401).json({ error: 'Email or password is incorrect.' })
        return
      }

      cookie.set(res, session.token, sessionLifetime)
      res.json({ account: session.account })
    },
    getSession(_req: Request, res: AuthenticatedResponse) {
      res.json({ account: res.locals.account })
    },
    async signOut(req: Request, res: Response) {
      await sessions.revoke(cookie.read(req))
      cookie.clear(res)
      res.status(204).end()
    },
  }
}
