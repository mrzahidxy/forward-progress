import { parse } from 'cookie'
import type { Request, Response } from 'express'

export function createSessionCookie(secure: boolean) {
  const name = secure ? '__Host-forward' : 'forward_local'
  const options = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' }

  return {
    read(req: Request) {
      return parse(req.headers.cookie ?? '')[name]
    },
    set(res: Response, token: string, maxAge: number) {
      res.cookie(name, token, { ...options, maxAge })
    },
    clear(res: Response) {
      res.clearCookie(name, options)
    },
  }
}
