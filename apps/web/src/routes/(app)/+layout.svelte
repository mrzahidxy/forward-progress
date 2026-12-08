<script lang="ts">
  import { onMount } from 'svelte'
  import { dev } from '$app/env'
  import { afterNavigate } from '$app/navigation'
  import { page } from '$app/state'
  import { failureMessage, request, RequestError, type Account, type Habit } from '#lib/api.ts'
  import { setSession } from '#lib/session.ts'
  import SignIn from './SignIn.svelte'
  import type { LayoutProps } from './$types'

  let { children }: LayoutProps = $props()
  const navigation = [
    { path: '/today', label: 'Today' },
    { path: '/habits', label: 'Habits' },
    { path: '/settings', label: 'Settings' },
  ]
  let currentPath = $derived(page.url.pathname === '/' ? '/today' : page.url.pathname)
  let main: HTMLElement | undefined
  let account = $state.raw<Account | null>(null)
  let habits = $state.raw<readonly Habit[] | null>(null)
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
    get offline() { return offline },
    get loading() { return loading },
    get failure() { return failure },
    get signingOut() { return signingOut },
    get signOutFailure() { return signOutFailure },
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
      const snapshot = await request<{ account: Account; habits?: Habit[] }>(path, options)
      if (controller.signal.aborted) return
      account = snapshot.account
      habits = snapshot.habits ?? null
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof RequestError && error.status === 401) {
        if (account) notice = 'Your session ended. Sign in again to continue.'
        account = null
      } else {
        failure = failureMessage(error)
      }
      habits = null
    } finally {
      if (!controller.signal.aborted) {
        activeCheck = undefined
        loading = false
        checked = true
      }
    }
  }

  function signedIn(current: Account) {
    if (!main?.isConnected) return
    account = current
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
            data-sveltekit-reload={offline ? '' : undefined}>{item.label}</a>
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
        <button class="secondary" onclick={refreshConnection} disabled={offline}>Try again</button>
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
