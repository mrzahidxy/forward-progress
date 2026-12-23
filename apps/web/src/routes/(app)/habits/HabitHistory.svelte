<script lang="ts">
  import { failureMessage, request, RequestError, type Habit, type HabitStatus } from '#lib/api.ts'
  import { getSession } from '#lib/session.ts'

  let { habit }: { habit: Habit } = $props()
  const session = getSession()
  type DatedEntry = { date: string; status: HabitStatus }
  let entries = $state<DatedEntry[]>([])
  let loading = $state(true)
  let failure = $state('')
  const ownerId = session.account?.id

  function dateLabel(date: string) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
      .format(new Date(`${date}T00:00:00Z`))
  }

  async function load() {
    loading = true
    failure = ''
    try {
      const result = await request<{ entries: DatedEntry[] }>(`/habits/${habit.id}/entries`)
      if (session.account?.id === ownerId) entries = result.entries
    } catch (error) {
      failure = failureMessage(error)
      if (error instanceof RequestError && error.status === 401) void session.refreshHabits()
    } finally {
      loading = false
    }
  }

  void load()
</script>

<div class="surface history">
  {#if failure}
    <p class="notice failure" role="alert">{failure}</p>
    <button class="secondary" disabled={loading} onclick={load}><span class="ui-icon icon-refresh" aria-hidden="true"></span> Refresh history</button>
  {/if}
  {#if loading}
    <p role="status">Loading history…</p>
  {:else if entries.length === 0}
    <p>No saved entries yet.</p>
  {:else}
    <ul class="habit-list">
      {#each entries as entry (entry.date)}
        <li class="history-row">
          <strong>{dateLabel(entry.date)}</strong><span>{entry.status === 'completed' ? 'Completed' : 'Skipped'}</span>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .history { margin-top: 1rem; padding: .25rem 1rem; }
  .history :global(.habit-list) { margin: 0; }
  .history :global(.history-row) { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .25rem 1rem; padding: .6rem 0; overflow-wrap: anywhere; }
  .history :global(.history-row:first-child) { border-top: 0; }
  .history-row span { color: var(--muted); }
</style>
