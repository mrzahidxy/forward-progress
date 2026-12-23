<script lang="ts">
  import { getSession } from './session'

  const session = getSession()
  const timezone = $derived(session.account?.timezone)
  const snapshot = $derived(session.today)
  const date = $derived(snapshot && new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' })
    .format(new Date(`${snapshot.date}T00:00:00Z`)))
  const completed = $derived(snapshot?.habits.filter(habit => habit.entry?.status === 'completed').length ?? 0)
  const retry = $derived(session.todayRetry)
  const saving = $derived(session.todayPending !== null)
  let hoveredTooltip = $state<string | null>(null)
  let focusedTooltip = $state<string | null>(null)
  const openTooltip = $derived(hoveredTooltip ?? focusedTooltip)

  function dismissTooltip(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    hoveredTooltip = null
    focusedTooltip = null
  }

  $effect(() => {
    if (!timezone) return

    const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: timezone })
    let timer: ReturnType<typeof setTimeout>

    function scheduleRollover() {
      const now = Date.now()
      const currentDate = formatter.format(now)

      // Search for the date boundary in the account's timezone, including DST changes.
      let sameDay = now
      let nextDay = now + 48 * 60 * 60 * 1000
      while (nextDay - sameDay > 1) {
        const midpoint = Math.floor((sameDay + nextDay) / 2)
        if (formatter.format(midpoint) === currentDate) sameDay = midpoint
        else nextDay = midpoint
      }

      timer = setTimeout(() => {
        if (!session.offline) void session.refreshHabits()
        scheduleRollover()
      }, nextDay - Date.now())
    }

    scheduleRollover()
    return () => clearTimeout(timer)
  })
</script>

<svelte:window onkeydown={dismissTooltip} />

{#snippet iconAction(id: string, label: string, name: string, icon: 'check' | 'skip-forward', disabled: boolean, action: () => void)}
  <span class="icon-action" role="presentation"
    onpointerenter={(event) => { if (event.pointerType !== 'touch') hoveredTooltip = id }}
    onpointerleave={() => { if (hoveredTooltip === id) hoveredTooltip = null }}>
    <button type="button" class="icon-button" class:secondary={icon === 'skip-forward'} aria-label={name}
      aria-describedby={openTooltip === id ? id : undefined} {disabled} onclick={action}
      onfocus={() => { hoveredTooltip = null; focusedTooltip = id }}
      onblur={() => { if (focusedTooltip === id) focusedTooltip = null }}>
      <span class="action-icon" class:check={icon === 'check'} aria-hidden="true"></span>
    </button>
    {#if openTooltip === id}
      <span class="action-tooltip" {id} role="tooltip">{label}</span>
    {/if}
  </span>
{/snippet}

<header class="page-header">
  {#if !session.offline && !session.loading && !session.failure && date}<p class="eyebrow">{date}</p>{/if}
  <h1>A little progress, every day.</h1>
  <p>Make space for what matters. One step at a time.</p>
</header>

{#if session.todayFeedback}
  <p class="notice" role={session.todayFeedback.error ? 'alert' : 'status'}>{session.todayFeedback.message}</p>
{/if}
{#if !session.offline && session.loading}
  <p role="status">Loading habits…</p>
{:else if !session.offline && snapshot}
  <section class="surface progress" aria-labelledby="today-progress">
    <div><p class="eyebrow">A little at a time</p><h2 id="today-progress">Your progress today</h2><p>Every small step counts.</p></div>
    <p class="count">{completed} / {snapshot.habits.length}<span class="sr-only"> habits completed</span></p>
  </section>
  <section class="daily" aria-labelledby="today-habits">
    <p class="eyebrow">Your daily practice</p><h2 id="today-habits">Your next small steps</h2>
    {#if snapshot.habits.length}
      <ul class="habit-list">
        {#each snapshot.habits as habit (habit.id)}
          <li class="today-habit">
            <div>
              <strong>{habit.title}</strong>
              {#if habit.detail}<p>{habit.detail}</p>{/if}
              {#if session.todayPending === habit.id}<p role="status">Saving…</p>
              {:else if habit.entry}<p>{habit.entry.status === 'completed' ? 'Completed' : 'Skipped'}</p>{/if}
            </div>
            <div class="today-actions">
              {@render iconAction(`complete-${habit.id}`, 'Mark complete', `Mark ${habit.title} complete`, 'check',
                saving || habit.entry?.status === 'completed', () => session.logToday(habit.id, 'completed'))}
              {@render iconAction(`skip-${habit.id}`, 'Skip today', `Skip ${habit.title} today`, 'skip-forward',
                saving || habit.entry?.status === 'skipped', () => session.logToday(habit.id, 'skipped'))}
              {#if retry?.habitId === habit.id}
                <button class="secondary" disabled={saving} onclick={() => session.retryToday()}><span class="ui-icon icon-refresh" aria-hidden="true"></span>
                  {retry.status === 'completed' ? 'Retry completion' : 'Retry skip'}
                </button>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p>No habits yet.</p>
    {/if}
  </section>
{/if}

<style>
  section + section { margin-top: 1rem; }
  .page-header h1 { margin-top: .75rem; font-size: clamp(2.2rem, 5vw, 3rem); }
  .eyebrow { color: #627c69; font-size: .72rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
  .progress { display: flex; justify-content: space-between; align-items: center; gap: 1rem; background: #eef5ea; }
  .count { display: grid; place-items: center; flex-shrink: 0; width: 3.8rem; height: 3.8rem; border: 4px solid #b8d0b7; border-radius: 50%; font-weight: 700; }
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .daily { margin-top: 1.5rem; }
  .daily :global(.habit-list) { display: grid; gap: .75rem; }
  .daily :global(.habit-list li) { border: 1px solid #e4ece2; background: white; border-radius: .85rem; padding: .8rem 1rem; }
  .today-habit { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .5rem .75rem; overflow-wrap: anywhere; }
  .today-actions { display: flex; flex-wrap: wrap; gap: .35rem; }
  .icon-action { position: relative; }
  .icon-button { display: grid; place-items: center; inline-size: 44px; block-size: 44px; padding: 0; }
  .action-icon {
    inline-size: 20px;
    block-size: 20px;
    background: currentColor;
    mask: url('/icons/skip-forward.svg') center / contain no-repeat;
  }
  .action-icon.check { mask-image: url('/icons/check.svg'); }
  .action-tooltip {
    position: absolute;
    inset-block-end: 100%;
    inset-inline-end: 0;
    z-index: 1;
    padding: .3rem .55rem;
    border-radius: .35rem;
    background: var(--green);
    color: white;
    font-size: .875rem;
    white-space: nowrap;
  }
</style>
