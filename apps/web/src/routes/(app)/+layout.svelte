<script lang="ts">
  import { onMount } from 'svelte'
  import { dev } from '$app/env'
  import { afterNavigate } from '$app/navigation'
  import { page } from '$app/state'
import { failureMessage, request, RequestError, type Account, type Habit, type HabitEntry, type HabitLifecycle, type HabitStatus, type TodaySnapshot } from '#lib/api.ts'
  import { setSession, type HabitDraft } from '#lib/session.ts'
  import SignIn from './SignIn.svelte'
  import type { LayoutProps } from './$types'

  let { children }: LayoutProps = $props()
  const navigation = [
    { path: '/today', label: 'Today', icon: 'today' },
    { path: '/habits', label: 'Habits', icon: 'habits' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ]
  let currentPath = $derived(page.url.pathname === '/' ? '/today' : page.url.pathname)
  let main: HTMLElement | undefined
  let account = $state.raw<Account | null>(null)
  let draft = $state.raw<HabitDraft | null>(null)
  let pendingDraft = $state.raw<HabitDraft | null>(null)
  let habitCreateReview = $state<'required' | 'complete' | null>(null)
  let habitUnavailable = $state(false)
  let habitError = $state('')
  let habitSuccess = $state.raw<{ accountId: string; message: string } | null>(null)
  let lifecyclePending = $state<string | null>(null)
  let signInGeneration = 0
  let habits = $state.raw<readonly Habit[] | null>(null)
  type TodaySelection = { accountId: string; date: string; habitId: string; status: HabitStatus }
  let today = $state.raw<TodaySnapshot | null>(null)
  let todayPending = $state.raw<TodaySelection | null>(null)
  let todayRetry = $state.raw<TodaySelection | null>(null)
  let todayFeedback = $state.raw<{ accountId: string; date?: string; message: string; error: boolean } | null>(null)
  let offline = $state(false)
  let loading = $state(true)
  let checked = $state(false)
  let failure = $state('')
  let notice = $state('')
  let signingOut = $state(false)
  let signOutFailure = $state('')
  let activeCheck: AbortController | undefined
  let sessionChannel: BroadcastChannel | undefined

  setSession({
    get account() { return account },
    get habits() { return habits },
    get today() { return today },
    get todayPending() { return todayPending?.habitId ?? null },
    get todayRetry() { return todayRetry && isCurrentToday(todayRetry) ? todayRetry : null },
    get todayFeedback() {
      return todayFeedback && todayFeedback.accountId === account?.id &&
        (!todayFeedback.date || !today || todayFeedback.date === today.date) ? todayFeedback : null
    },
    logToday,
    async retryToday() { if (todayRetry) await saveTodayEntry(todayRetry) },
    get offline() { return offline },
    get loading() { return loading },
    get failure() { return failure },
    get signingOut() { return signingOut },
    get signOutFailure() { return signOutFailure },
    get habitDraft() { return draft?.accountId === account?.id ? draft : null },
    setHabitDraft(value) {
      if (pendingDraft || (value && value.accountId !== account?.id)) return
      if (!draft || !value) resetHabitEditor()
      draft = value
    },
    get habitPending() { return !!pendingDraft },
    get habitLifecyclePending() { return lifecyclePending !== null },
    get habitCreateReview() { return habitCreateReview },
    get habitUnavailable() { return habitUnavailable },
    get habitError() { return habitError },
    get habitSuccess() { return habitSuccess && habitSuccess.accountId === account?.id ? habitSuccess.message : '' },
    saveHabit,
    async setHabitStatus(habitId, status) { await updateHabitStatus(habitId, status) },
    refreshHabits: refreshSession,
    checkHabitList,
    register,
    signOut,
  })

  afterNavigate(({ from, to }) => {
    if (from && from.url.pathname === to?.url.pathname) return
    notice = ''
    signOutFailure = ''
    refreshConnection()
  })

  function restored(event: PageTransitionEvent) {
    if (event.persisted) refreshConnection()
  }

  function becameVisible() {
    if (document.visibilityState === 'visible') refreshConnection()
  }

  onMount(() => {
    if (typeof BroadcastChannel === 'function') {
      sessionChannel = new BroadcastChannel('forward-session')
      sessionChannel.onmessage = (event) => {
        if (event.data === 'changed') refreshConnection()
      }
    }

    if (!dev && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/service-worker.js', { type: 'module' }).catch(() => {
        console.warn('The installation service worker could not start.')
      })
    }

    return () => {
      cancelSessionCheck()
      sessionChannel?.close()
      sessionChannel = undefined
    }
  })

  function cancelSessionCheck() {
    activeCheck?.abort()
    activeCheck = undefined
  }

  function refreshConnection() {
    offline = !navigator.onLine
    if (offline) {
      cancelSessionCheck()
      loading = false
      checked = true
    } else {
      void refreshSession()
    }
  }

  async function refreshSession() {
    activeCheck?.abort()
    const controller = new AbortController()
    activeCheck = controller
    const options = { signal: controller.signal }
    loading = true
    failure = ''
    try {
      const path = currentPath === '/settings' ? '/session' : '/habits?include=account'
      const daily = currentPath === '/today' ? await request<TodaySnapshot>('/habits/today', options) : null
      const snapshot = daily ?? await request<{ account: Account; habits?: Habit[] }>(path, options)
      if (controller.signal.aborted) return false
      acceptAccount(snapshot.account)
      habits = snapshot.habits ?? null
      today = daily
      return Array.isArray(habits)
    } catch (error) {
      if (controller.signal.aborted) return false
      if (error instanceof RequestError && error.status === 401) {
        if (account) notice = 'Your session ended. Sign in again to continue.'
        account = null
      } else {
        failure = failureMessage(error)
      }
      habits = null
      today = null
      return false
    } finally {
      if (!controller.signal.aborted) {
        activeCheck = undefined
        loading = false
        checked = true
      }
    }
  }

  function acceptAccount(current: Account) {
    if (draft && draft.accountId !== current.id) resetHabitEditor()
    if (habitSuccess && habitSuccess.accountId !== current.id) habitSuccess = null
    const todayOwner = today?.account.id ?? todayPending?.accountId ?? todayRetry?.accountId ?? todayFeedback?.accountId
    if (todayOwner && todayOwner !== current.id) resetToday()
    if (!account) notice = ''
    if (account?.id !== current.id) signInGeneration++
    account = current
  }

  function resetToday() {
    today = null
    todayPending = null
    todayRetry = null
    todayFeedback = null
  }

  function isCurrentToday(selection: TodaySelection) {
    return selection.accountId === account?.id && today?.date === selection.date &&
      today.account.id === selection.accountId && today.habits.some(habit => habit.id === selection.habitId)
  }

  async function logToday(habitId: string, status: HabitStatus) {
    const snapshot = today
    const habit = snapshot?.habits.find(row => row.id === habitId)
    if (!snapshot || !habit || habit.entry?.status === status) return
    await saveTodayEntry({ accountId: snapshot.account.id, date: snapshot.date, habitId, status })
  }

  async function saveTodayEntry(selection: TodaySelection) {
    if (loading || offline || todayPending || !isCurrentToday(selection)) return
    const { accountId, date, habitId, status } = selection
    const submittedGeneration = signInGeneration
    todayPending = selection
    todayRetry = null
    todayFeedback = null
    try {
      const { entry } = await request<{ entry: HabitEntry }>(`/habits/${habitId}/today`, {
        method: 'PUT', signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json', 'X-Expected-Account-Id': accountId },
        body: JSON.stringify({ date, status }),
      })
      if (todayPending !== selection || account?.id !== accountId) return
      todayFeedback = { accountId, date, message: status === 'completed' ? 'Completed. Saved.' : 'Skipped. Saved.', error: false }
      if (today && isCurrentToday(selection)) {
        today = { ...today, habits: today.habits.map(habit => habit.id === habitId ? { ...habit, entry } : habit) }
      }
      // Replace a read that may still be returning the snapshot from before the write.
      if (loading && currentPath === '/today') void refreshSession()
    } catch (error) {
      if (todayPending !== selection) return
      if (account && account.id !== accountId) return
      todayFeedback = { accountId, message: failureMessage(error), error: true }
      if (error instanceof RequestError) {
        if (error.status === 404 || (error.status === 409 && error.code === 'DAY_CHANGED')) {
          void refreshSession()
          return
        }
        if (error.status === 401 || error.status === 409) {
          todayRetry = selection
          if (submittedGeneration === signInGeneration) {
            account = null
            habits = null
            today = null
            notice = 'Your session changed. Sign in again to continue.'
          }
          void refreshSession()
          return
        }
      }
      todayRetry = selection
    } finally {
      if (todayPending === selection) todayPending = null
    }
  }

  function resetHabitEditor() {
    draft = null
    pendingDraft = null
    habitError = ''
    habitSuccess = null
    habitCreateReview = null
    habitUnavailable = false
  }

  async function checkHabitList() {
    const reviewedDraft = draft
    if (!reviewedDraft || reviewedDraft.accountId !== account?.id || offline || habitCreateReview !== 'required') return
    if (await refreshSession() && draft === reviewedDraft && !offline) habitCreateReview = 'complete'
  }

  async function saveHabit() {
    const submitted = draft
    if (!submitted || submitted.accountId !== account?.id || pendingDraft || offline || habitUnavailable || habitCreateReview === 'required') return
    const submittedGeneration = signInGeneration
    const signal = AbortSignal.timeout(15_000)
    pendingDraft = submitted
    habitError = ''
    try {
      await request<{ habit: Habit }>(submitted.id ? `/habits/${submitted.id}` : '/habits', {
        method: submitted.id ? 'PUT' : 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', 'X-Expected-Account-Id': submitted.accountId },
        body: JSON.stringify({ title: submitted.title.trim(), detail: submitted.detail.trim() || null }),
      })
      if (draft !== submitted) return
      resetHabitEditor()
      habitSuccess = { accountId: submitted.accountId, message: submitted.id ? 'Habit updated. Saved.' : 'Habit created. Saved.' }
      if (account?.id === submitted.accountId) void refreshSession()
    } catch (cause) {
      if (draft !== submitted) return
      if (cause instanceof RequestError && (cause.status === 401 || cause.status === 409)) {
        habitError = 'Your session changed. Check your account before trying again.'
        // Hide an invalidated session even if the following read fails or is interrupted.
        // A delayed response from before a newer sign-in must not invalidate that sign-in.
        if (submittedGeneration === signInGeneration) {
          account = null
          habits = null
          today = null
          notice = 'Your session changed. Sign in again to continue.'
        }
        await refreshSession()
      } else if (submitted.id && cause instanceof RequestError && cause.status === 404) {
        habitUnavailable = true
        habitError = 'This habit is no longer available. Return to the list to see your habits.'
      } else {
        if (!submitted.id && (!(cause instanceof RequestError) || cause.status >= 500)) {
          habitCreateReview = 'required'
          return
        }
        habitError = signal.aborted ? 'The update timed out. Check your connection and try again.' : failureMessage(cause)
      }
    } finally {
      if (pendingDraft === submitted) pendingDraft = null
    }
  }

  async function updateHabitStatus(habitId: string, status: HabitLifecycle) {
    const current = habits?.find(habit => habit.id === habitId)
    const accountId = account?.id
    if (!current || !accountId || lifecyclePending || offline) return
    lifecyclePending = habitId
    habitError = ''
    try {
      await request<{ habit: Habit }>(`/habits/${habitId}/status`, {
        method: 'PUT', signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json', 'X-Expected-Account-Id': accountId },
        body: JSON.stringify({ status }),
      })
      if (account?.id === accountId) {
        habitSuccess = { accountId, message: status === 'paused' ? 'Habit paused. History kept.' :
          status === 'archived' ? 'Habit archived. History kept.' : status === 'active' && current.status === 'archived' ?
            'Habit restored. History kept.' : 'Habit resumed. History kept.' }
        void refreshSession()
      }
    } catch (error) {
      if (account?.id === accountId) habitError = failureMessage(error)
      if (error instanceof RequestError && error.status === 401) void refreshSession()
    } finally {
      if (lifecyclePending === habitId) lifecyclePending = null
    }
  }
  function signedIn(current: Account) {
    if (!main?.isConnected) return
    signInGeneration++
    acceptAccount(current)
    signOutFailure = ''
    notice = 'Signed in.'
    sessionChannel?.postMessage('changed')
    refreshConnection()
    main.focus()
  }

  function register(current: Account) {
    signedIn(current)
    notice = 'Your account is ready. You’re signed in.'
  }

  async function signOut() {
    signingOut = true
    signOutFailure = ''
    try {
      await request<void>('/session', { method: 'DELETE' })
      cancelSessionCheck()
      resetHabitEditor()
      resetToday()
      account = null
      habits = null
      loading = false
      notice = 'Signed out.'
      sessionChannel?.postMessage('changed')
      main?.focus()
    } catch (error) {
      signOutFailure = failureMessage(error)
    } finally {
      signingOut = false
    }
  }
</script>

<svelte:head><title>{currentPath === '/register' ? 'Create an account · Forward' : 'Forward'}</title></svelte:head>

<svelte:window ononline={refreshConnection} onoffline={refreshConnection} onpageshow={restored} />
<svelte:document onvisibilitychange={becameVisible} />

<div class:signed-in={account !== null}>
  <a class="skip-link" href="#main">Skip to content</a>
  <aside class="sidebar">
    <a class="wordmark" href="/" data-sveltekit-reload={offline ? '' : undefined}>forward<span>.</span></a>
    {#if account}
      <nav aria-label="Main navigation">
        {#each navigation as item (item.path)}
          <a href={item.path} aria-current={item.path === currentPath ? 'page' : undefined}
            data-sveltekit-reload={offline ? '' : undefined}><span class={`ui-icon icon-${item.icon}`} aria-hidden="true"></span> {item.label}</a>
        {/each}
      </nav>
    {/if}
  </aside>
  <main id="main" tabindex="-1" bind:this={main}>
    {#if offline}
      <p class="notice" role="status">You’re offline. Connect to the internet to access or save your account data.</p>
    {/if}
    {#if notice}<p class="notice" role="status">{notice}</p>{/if}
    {#if failure}
      <div class="notice failure" role="alert">
        <span>{failure}</span>
        <button class="secondary" onclick={refreshConnection} disabled={offline}><span class="ui-icon icon-refresh" aria-hidden="true"></span> Try again</button>
      </div>
    {/if}
    {#if page.error || account}
      {@render children()}
    {:else if checked}
      {#if currentPath === '/register'}
        {@render children()}
      {:else}
        <SignIn {offline} onSignIn={signedIn} />
      {/if}
    {:else}
      <p role="status">Checking your session…</p>
    {/if}
  </main>
</div>
