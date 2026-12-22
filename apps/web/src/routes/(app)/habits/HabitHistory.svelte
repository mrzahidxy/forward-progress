<script lang="ts">
  import { failureMessage, request, RequestError, type Habit, type HabitStatus } from '#lib/api.ts'
  import { getSession } from '#lib/session.ts'

  let { habit, onClose }: { habit: Habit; onClose: () => void } = $props()
  const session = getSession()
  type DatedEntry = { date: string; status: HabitStatus }
  type Correction = { date: string; status: HabitStatus }
  let entries = $state<DatedEntry[]>([])
  let loading = $state(true)
  let saving = $state(false)
  let failure = $state('')
  let notice = $state('')
  let retry = $state<Correction | null>(null)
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

  async function correct(date: string, status: HabitStatus) {
    if (!ownerId || session.account?.id !== ownerId || saving) return
    const selection = { date, status }
    retry = selection
    saving = true
    failure = ''
    notice = ''
    try {
      const { entry } = await request<{ entry: { status: HabitStatus } }>(`/habits/${habit.id}/entries/${date}`, {
        method: 'PUT',
        signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json', 'X-Expected-Account-Id': ownerId },
        body: JSON.stringify({ status }),
      })
      if (session.account?.id !== ownerId) return
      entries = entries.map(row => row.date === date ? { ...row, status: entry.status } : row)
      retry = null
      notice = `Entry for ${dateLabel(date)} updated. Saved.`
    } catch (error) {
      if (session.account?.id !== ownerId) return
      failure = failureMessage(error)
      if (error instanceof RequestError && error.status === 401) void session.refreshHabits()
    } finally {
      saving = false
    }
  }

  void load()
</script>

<section class="surface history" aria-labelledby="history-title">
  <header>
    <div>
      <h2 id="history-title">{habit.title} history</h2>
      {#if habit.detail}<p>{habit.detail}</p>{/if}
    </div>
    <button class="secondary" onclick={onClose}>Close history</button>
  </header>
  {#if notice}<p class="notice" role="status">{notice}</p>{/if}
  {#if saving}<p role="status">Saving…</p>{/if}
  {#if failure}
    <p class="notice failure" role="alert">{failure}</p>
    {#if retry}<button class="secondary" disabled={saving} onclick={() => correct(retry!.date, retry!.status)}>Retry save</button>{/if}
    <button class="secondary" disabled={loading || saving} onclick={load}>Refresh history</button>
  {/if}
  {#if loading}
    <p role="status">Loading history…</p>
  {:else if entries.length === 0}
    <p>No saved entries yet.</p>
  {:else}
    <ul class="habit-list">
      {#each entries as entry (entry.date)}
        <li class="history-row">
          <div><strong>{dateLabel(entry.date)}</strong><p>{entry.status === 'completed' ? 'Completed' : 'Skipped'}</p></div>
          <div class="actions" aria-label={`Correct entry for ${dateLabel(entry.date)}`}>
            <button class="secondary" disabled={saving || entry.status === 'completed'}
              onclick={() => correct(entry.date, 'completed')}>Complete</button>
            <button class="secondary" disabled={saving || entry.status === 'skipped'}
              onclick={() => correct(entry.date, 'skipped')}>Skip</button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .history { margin-top: 1rem; }
  header, .history-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
  header { margin-bottom: .75rem; }
  .history-row { flex-wrap: wrap; }
  .actions { display: flex; flex-wrap: wrap; gap: .5rem; }
</style>
