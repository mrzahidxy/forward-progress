<script lang="ts">
  import { getSession } from './session'

  import type { Habit } from './api'

  let { title, onEdit, onHistory }: {
    title: string
    onEdit?: (habit: Habit, button: HTMLButtonElement) => void
    onHistory?: (habit: Habit) => void
  } = $props()
  const session = getSession()
</script>

{#if !session.offline && session.loading}
  <p role="status">Loading habits…</p>
{:else if !session.offline && session.habits}
  <section class="surface" aria-labelledby="habits-title">
    <h2 id="habits-title">{title}</h2>
    {#if session.habits.length === 0}
      <p>No habits yet.</p>
    {:else}
      <ul class="habit-list">
        {#each session.habits as habit (habit.id)}
          {#if onEdit}
            <li class="editable">
              <div><strong>{habit.title}</strong>{#if habit.detail}<p>{habit.detail}</p>{/if}</div>
              <div class="actions">
                {#if onHistory}<button class="secondary" onclick={() => onHistory?.(habit)}>History</button>{/if}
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
{/if}

<style>
  .editable { display: flex; align-items: center; justify-content: space-between; gap: 1rem; overflow-wrap: anywhere; }
  .actions { display: flex; flex-wrap: wrap; gap: .5rem; }
</style>
