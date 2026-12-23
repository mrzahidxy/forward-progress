<script lang="ts">
  import { getSession } from './session'

  import type { Habit, HabitLifecycle } from './api'

  let { title, onEdit, onStatus, onHistory, onDetails }: {
    title: string
    onEdit?: (habit: Habit, button: HTMLButtonElement) => void
    onStatus?: (habit: Habit, status: HabitLifecycle) => void
    onHistory?: (habit: Habit) => void
    onDetails?: (habit: Habit, button: HTMLButtonElement) => void
  } = $props()
  const session = getSession()
  let selectedTab = $state<'habits' | 'archived'>('habits')

  function switchTab(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    selectedTab = event.key === 'Home' ? 'habits' : event.key === 'End' ? 'archived' :
      selectedTab === 'habits' ? 'archived' : 'habits'
    const target = event.currentTarget as HTMLElement
    target.parentElement?.querySelector<HTMLButtonElement>(`#${selectedTab}-tab`)?.focus()
  }
</script>

{#if !session.offline && session.loading}
  <p role="status">Loading habits…</p>
{:else if !session.offline && session.habits}
  {@const active = session.habits.filter(habit => habit.status !== 'archived')}
  {@const archived = session.habits.filter(habit => habit.status === 'archived')}
  {#if onStatus}
    <div class="tabs" role="tablist" aria-label="Habit lists">
      <button id="habits-tab" type="button" role="tab" aria-selected={selectedTab === 'habits'} aria-controls="habits-panel" tabindex={selectedTab === 'habits' ? 0 : -1} onkeydown={switchTab} onclick={() => selectedTab = 'habits'}><span class="ui-icon icon-habits" aria-hidden="true"></span> Habits</button>
      <button id="archived-tab" type="button" role="tab" aria-selected={selectedTab === 'archived'} aria-controls="archived-panel" tabindex={selectedTab === 'archived' ? 0 : -1} onkeydown={switchTab} onclick={() => selectedTab = 'archived'}><span class="ui-icon icon-archive" aria-hidden="true"></span> Archived</button>
    </div>
  {/if}
  <div id="habits-panel" role="tabpanel" tabindex="0" class="surface" aria-labelledby={onStatus ? 'habits-tab' : 'habits-title'} hidden={selectedTab !== 'habits'}>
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
                {#if onDetails}<button class="secondary details-trigger" aria-label={`View actions for ${habit.title}`} title="View actions" onclick={(event) => onDetails?.(habit, event.currentTarget)}><span class="ui-icon icon-more" aria-hidden="true"></span></button>{:else}
                {#if onHistory}<button class="secondary" onclick={() => onHistory?.(habit)}><span class="ui-icon icon-history" aria-hidden="true"></span> History</button>{/if}
                {#if onStatus}<button class="secondary" disabled={session.habitLifecyclePending || session.offline}
                  onclick={() => onStatus?.(habit, habit.status === 'paused' ? 'active' : 'paused')}><span class={habit.status === 'paused' ? 'ui-icon icon-play' : 'ui-icon icon-pause'} aria-hidden="true"></span> {habit.status === 'paused' ? 'Resume' : 'Pause'}</button>{/if}
                {#if onStatus}<button class="secondary" disabled={session.habitLifecyclePending || session.offline}
                  onclick={() => onStatus?.(habit, 'archived')}><span class="ui-icon icon-archive" aria-hidden="true"></span> Archive</button>{/if}
                <button class="secondary" aria-label={`Edit ${habit.title}`} disabled={!!session.habitDraft}
                  onclick={(event) => onEdit?.(habit, event.currentTarget)}><span class="ui-icon icon-edit" aria-hidden="true"></span> Edit</button>
                {/if}
              </div>
            </li>
          {:else}
            <li><strong>{habit.title}</strong>{#if habit.detail}<p>{habit.detail}</p>{/if}</li>
          {/if}
        {/each}
      </ul>
    {/if}
  </div>
  {#if onStatus}
    <div id="archived-panel" role="tabpanel" tabindex="0" class="surface" aria-labelledby="archived-tab" hidden={selectedTab !== 'archived'}>
      <h2 id="archived-title">Archived</h2>
      {#if archived.length === 0}
        <p>No archived habits.</p>
      {:else}
        <ul class="habit-list">
          {#each archived as habit (habit.id)}
            <li class="editable">
              <div><strong>{habit.title}</strong>{#if habit.detail}<p>{habit.detail}</p>{/if}</div>
              <div class="actions">
                {#if onDetails}<button class="secondary details-trigger" aria-label={`View actions for ${habit.title}`} title="View actions" onclick={(event) => onDetails?.(habit, event.currentTarget)}><span class="ui-icon icon-more" aria-hidden="true"></span></button>{:else}
                {#if onHistory}<button class="secondary" onclick={() => onHistory?.(habit)}><span class="ui-icon icon-history" aria-hidden="true"></span> History</button>{/if}
                <button class="secondary" disabled={session.habitLifecyclePending || session.offline}
                  onclick={() => onStatus?.(habit, 'active')}><span class="ui-icon icon-restore" aria-hidden="true"></span> Restore</button>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
{/if}

<style>
  .editable { display: flex; align-items: center; justify-content: space-between; gap: 1rem; overflow-wrap: anywhere; }
  .actions { display: flex; flex-wrap: wrap; gap: .5rem; }
  .details-trigger { min-width: 2.75rem; padding-inline: .5rem; }
  .tabs { display: flex; gap: .5rem; margin-bottom: 1rem; }
  .tabs button { background: transparent; color: var(--muted); border-color: transparent; }
  .tabs button[aria-selected='true'] { background: #dce9d9; color: #294d38; }
  .tabs button:not(:disabled):hover { background: #e8f1e5; }
  .status { margin-inline-start: .35rem; color: var(--muted); font-size: .875rem; }
</style>
