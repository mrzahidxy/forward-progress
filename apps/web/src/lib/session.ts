import { createContext } from 'svelte'
import type { Account, Habit } from './api'

export const [getSession, setSession] = createContext<{
  readonly account: Account | null
  readonly habits: readonly Habit[] | null
  readonly offline: boolean
  readonly loading: boolean
  readonly failure: string
  readonly signingOut: boolean
  readonly signOutFailure: string
  register(account: Account): void
  signOut(): Promise<void>
}>()
