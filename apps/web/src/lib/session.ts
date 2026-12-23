import { createContext } from 'svelte'
import type { Account, Habit, HabitLifecycle, HabitStatus, TodaySnapshot } from './api'

export type HabitDraft = { accountId: string; id: string | null; title: string; detail: string }

export const [getSession, setSession] = createContext<{
  readonly account: Account | null
  readonly habits: readonly Habit[] | null
  readonly today: TodaySnapshot | null
  readonly todayPending: string | null
  readonly todayRetry: { readonly habitId: string; readonly status: HabitStatus } | null
  readonly todayFeedback: { readonly message: string; readonly error: boolean } | null
  logToday(habitId: string, status: HabitStatus): Promise<void>
  retryToday(): Promise<void>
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
  readonly habitLifecyclePending: boolean
  readonly habitCreateReview: 'required' | 'complete' | null
  readonly habitUnavailable: boolean
  readonly habitError: string
  readonly habitSuccess: string
  saveHabit(): Promise<void>
  setHabitStatus(habitId: string, status: HabitLifecycle): Promise<void>
  register(account: Account): void
  signOut(): Promise<void>
}>()
