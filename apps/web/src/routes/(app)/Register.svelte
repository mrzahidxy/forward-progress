<script lang="ts">
  import { onMount } from 'svelte'
  import { failureMessage, request, type Account } from '#lib/api.ts'

  let { offline, onRegister }: { offline: boolean; onRegister: (account: Account) => void | Promise<void> } = $props()
  let email = $state('')
  let password = $state('')
  let confirmation = $state('')
  let timezone = $state('UTC')
  let pending = $state(false)
  let failure = $state('')

  onMount(() => {
    const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (browserTimezone) timezone = browserTimezone
  })

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (pending || offline) return

    failure = ''
    if (password !== confirmation) {
      failure = 'Those passwords do not match.'
      return
    }

    pending = true
    try {
      const { account } = await request<{ account: Account }>('/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, timezone }),
      })
      await onRegister(account)
    } catch (error) {
      failure = failureMessage(error)
    } finally {
      pending = false
    }
  }
</script>

<section class="register surface" aria-labelledby="register-title">
  <p class="register-eyebrow">A fresh start</p>
  <h1 id="register-title">Your own space to grow.</h1>
  <p>Create a space for the habits you want to return to.</p>

  <form onsubmit={submit} aria-busy={pending}>
    <label for="register-email">Email address</label>
    <input id="register-email" name="email" type="email" required autocomplete="email" autocapitalize="none" spellcheck={false} maxlength={254} bind:value={email} />

    <label for="register-password">Password</label>
    <input id="register-password" name="password" type="password" required minlength={12} maxlength={128} autocomplete="new-password" aria-describedby="register-password-help" bind:value={password} />
    <p id="register-password-help" class="field-hint">Use 12 to 128 characters.</p>

    <label for="register-confirmation">Confirm password</label>
    <input id="register-confirmation" name="confirmation" type="password" required minlength={12} maxlength={128} autocomplete="new-password" bind:value={confirmation} />

    <label for="register-timezone">Timezone</label>
    <input id="register-timezone" name="timezone" type="text" required autocomplete="off" maxlength={100} bind:value={timezone} />
    <p class="field-hint">Your local timezone keeps dates consistent across devices. You can change it here.</p>

    {#if failure}<p class="failure" role="alert">{failure}</p>{/if}
    <button disabled={pending || offline} type="submit"><span class="ui-icon icon-add" aria-hidden="true"></span> {pending ? 'Creating your space…' : 'Create account'}</button>
  </form>
  <p class="auth-switch">Already have an account? <a href="/today"><span class="ui-icon icon-sign-in" aria-hidden="true"></span> Sign in</a></p>
</section>
