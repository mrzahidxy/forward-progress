<script lang="ts">
  import { getSession } from './session'

  import type { Habit, HabitLifecycle } from './api'

  let { title, onEdit, onStatus, onHistory }: {
    title: string
    onEdit?: (habit: Habit, button: HTMLButtonElement) => void
    onStatus?: (habit: Habit, status: HabitLifecycle) => void
    onHistory?: (habit: Habit) => void
  } = $props()
  const session = getSession()
</script>

{#if !session.offline && session.loading}
  <p role="status">Loading habits…</p>
{:else if !session.offline && session.habits}
  {@const active = session.habits.filter(habit => habit.status !== 'archived')}
  {@const archived = session.habits.filter(habit => habit.status === 'archived')}
  <section class="surface" aria-labelledby="habits-title">
    <h2 id="habits-title">{title}</h2>
    {#if active.length === 0}
      <p>No habits yet.</p>
    {:else}
      <ul class="habit-list">
        {#each active as habit (habit.id)}
          {#if onEdit}
            <li class="editable">
              <div><strong>{habit.title}</strong>{#if habit.status === 'paused'} <span class="status">Paused</span>{/if}{#if habit.detail}<p>{habit.detail}</p>{/if}</div>
              <div class="actions">
                {#if onHistory}<button class="secondary" onclick={() => onHistory?.(habit)}>History</button>{/if}
                {#if onStatus}<button class="secondary" disabled={session.habitLifecyclePending || session.offline}
                  onclick={() => onStatus?.(habit, habit.status === 'paused' ? 'active' : 'paused')}>{habit.status === 'paused' ? 'Resume' : 'Pause'}</button>{/if}
                {#if onStatus}<button class="secondary" disabled={session.habitLifecyclePending || session.offline}
                  onclick={() => onStatus?.(habit, 'archived')}>Archive</button>{/if}
                <button class="secondary" aria-label={`Edit ${habit.title}`} disabled={!!session.habitDraft}
                  onclick={(event) => onEdit?.(habit, event.currentTarget)}>Edit</button>
              </div>
            </li>
          {:else}
            <li><strong>{habit.title}</strong>{#if habit.detail}<p>{habit.detail}</p>{/if}</li>
          {/if}
        {/each}
      </ul>
    {/if}
  </section>
  {#if onStatus}
    <section class="surface archived" aria-labelledby="archived-title">
      <h2 id="archived-title">Archived</h2>
      {#if archived.length === 0}
        <p>No archived habits.</p>
      {:else}
        <ul class="habit-list">
          {#each archived as habit (habit.id)}
            <li class="editable">
              <div><strong>{habit.title}</strong>{#if habit.detail}<p>{habit.detail}</p>{/if}</div>
              <div class="actions">
                {#if onHistory}<button class="secondary" onclick={() => onHistory?.(habit)}>History</button>{/if}
                <button class="secondary" disabled={session.habitLifecyclePending || session.offline}
                  onclick={() => onStatus?.(habit, 'active')}>Restore</button>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
{/if}

<style>
  .editable { display: flex; align-items: center; justify-content: space-between; gap: 1rem; overflow-wrap: anywhere; }
  .actions { display: flex; flex-wrap: wrap; gap: .5rem; }
  .archived { margin-top: 1rem; }
  .status { margin-inline-start: .35rem; color: var(--muted); font-size: .875rem; }
</style>
