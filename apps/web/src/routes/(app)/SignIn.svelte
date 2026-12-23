<script lang="ts">
  import { failureMessage, request, type Account } from '#lib/api.ts'

  let { offline, onSignIn }: { offline: boolean; onSignIn: (account: Account) => void } = $props()
  let email = $state('')
  let password = $state('')
  let pending = $state(false)
  let failure = $state('')

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (pending || offline) return

    failure = ''
    pending = true
    try {
      const { account } = await request<{ account: Account }>('/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      onSignIn(account)
    } catch (error) {
      failure = failureMessage(error)
    } finally {
      pending = false
    }
  }
</script>

<section class="sign-in surface" aria-labelledby="sign-in-title">
  <h1 id="sign-in-title">Sign in</h1>
  <p>Access your personal space.</p>
  <form onsubmit={submit}>
    <label for="email">Email address</label>
    <input id="email" name="email" type="text" inputmode="email" autocapitalize="none" spellcheck={false} required autocomplete="username" maxlength={254} bind:value={email} />
    <label for="password">Password</label>
    <input id="password" name="password" type="password" required autocomplete="current-password" maxlength={128} bind:value={password} />
    {#if failure}<p class="failure" role="alert">{failure}</p>{/if}
    <button disabled={pending || offline} type="submit"><span class="ui-icon icon-sign-in" aria-hidden="true"></span> {pending ? 'Signing in…' : 'Sign in'}</button>
  </form>
</section>
<p class="auth-switch">New to Forward? <a href="/register"><span class="ui-icon icon-add" aria-hidden="true"></span> Create an account</a></p>
