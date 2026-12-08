<script lang="ts">
  import { getSession } from '#lib/session.ts'

  const session = getSession()
</script>

<header class="page-header"><h1>Settings</h1></header>
{#if !session.offline && !session.loading && !session.failure && session.account}
  <section class="surface account" aria-labelledby="account-title">
    <h2 id="account-title">Account</h2>
    <dl>
      <dt>Email address</dt><dd>{session.account.email}</dd>
      <dt>Timezone</dt><dd>{session.account.timezone}</dd>
    </dl>
    {#if session.signOutFailure}<p class="failure" role="alert">{session.signOutFailure}</p>{/if}
    <button onclick={session.signOut} disabled={session.signingOut}>
      {session.signingOut ? 'Signing out…' : 'Sign out'}
    </button>
  </section>
{/if}
