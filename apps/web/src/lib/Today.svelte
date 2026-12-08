<script lang="ts">
  import HabitList from './HabitList.svelte'
  import { getSession } from './session'

  const session = getSession()
  const timezone = $derived(session.account?.timezone)
  let date = $state('')

  $effect(() => {
    if (!timezone) {
      date = ''
      return
    }

    const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: timezone })
    let timer: ReturnType<typeof setTimeout>

    function refreshDate() {
      clearTimeout(timer)
      const now = Date.now()
      const currentDate = formatter.format(now)
      date = currentDate

      // Search for the date boundary in the account's timezone, including DST changes.
      let sameDay = now
      let nextDay = now + 48 * 60 * 60 * 1000
      while (nextDay - sameDay > 1) {
        const midpoint = Math.floor((sameDay + nextDay) / 2)
        if (formatter.format(midpoint) === currentDate) sameDay = midpoint
        else nextDay = midpoint
      }

      timer = setTimeout(refreshDate, nextDay - Date.now())
    }

    function becameVisible() {
      if (document.visibilityState === 'visible') refreshDate()
    }

    refreshDate()
    document.addEventListener('visibilitychange', becameVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', becameVisible)
    }
  })
</script>

<header class="page-header">
  <h1>Today</h1>
  {#if !session.offline && !session.loading && !session.failure && date}<p>{date}</p>{/if}
</header>
<HabitList title="Your daily habits" />
