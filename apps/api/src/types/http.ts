import type { Response } from 'express'
import type { SessionAccount } from '../services/session.service.js'

export type AuthenticatedResponse = Response<unknown, { account: SessionAccount }>
