<script lang="ts">
  import { goto } from '$app/navigation'
  import { getSession } from '#lib/session.ts'
  import Register from '../Register.svelte'

  const session = getSession()

  $effect(() => {
    if (session.account) void goto('/today', { replace: true })
  })
</script>

<Register offline={session.offline} onRegister={session.register} />
