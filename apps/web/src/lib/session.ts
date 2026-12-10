import { createContext } from 'svelte'
import type { Account, Habit } from './api'

export type HabitDraft = { accountId: string; id: string | null; title: string; detail: string }

export const [getSession, setSession] = createContext<{
  readonly account: Account | null
  readonly habits: readonly Habit[] | null
  readonly offline: boolean
  readonly loading: boolean
  readonly failure: string
  readonly signingOut: boolean
  readonly signOutFailure: string
  readonly habitDraft: HabitDraft | null
  setHabitDraft(draft: HabitDraft | null): void
  refreshHabits(): Promise<boolean>
  checkHabitList(): Promise<void>
  readonly habitPending: boolean
  readonly habitCreateReview: 'required' | 'complete' | null
  readonly habitUnavailable: boolean
  readonly habitError: string
  readonly habitSuccess: string
  saveHabit(): Promise<void>
  register(account: Account): void
  signOut(): Promise<void>
}>()
