<script lang="ts">
  import { getSession } from '#lib/session.ts'

  const session = getSession()
</script>

<header class="page-header"><p class="eyebrow">Your space</p><h1>Settings</h1><p>A few details about your space.</p></header>
{#if !session.offline && !session.loading && !session.failure && session.account}
  <section class="surface account" aria-labelledby="account-title">
    <h2 id="account-title">Account &amp; connection</h2><p>Your habits are saved to your account when you’re online.</p>
    <dl>
      <dt>Email address</dt><dd>{session.account.email}</dd>
      <dt>Timezone</dt><dd>{session.account.timezone}</dd>
    </dl>
    {#if session.signOutFailure}<p class="failure" role="alert">{session.signOutFailure}</p>{/if}
    <button onclick={session.signOut} disabled={session.signingOut}><span class="ui-icon icon-sign-out" aria-hidden="true"></span>
      {session.signingOut ? 'Signing out…' : 'Sign out'}
    </button>
  </section>
{/if}

<style>.eyebrow { font-size: .72rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; margin-bottom: .75rem; }</style>
