<script lang="ts">
  import { tick } from 'svelte'
  import HabitList from '#lib/HabitList.svelte'
  import type { Habit } from '#lib/api.ts'
  import { getSession } from '#lib/session.ts'
  import HabitEditor from './HabitEditor.svelte'
  import HabitHistory from './HabitHistory.svelte'

  const session = getSession()
  let newButton: HTMLButtonElement
  let heading: HTMLHeadingElement
  let trigger: HTMLElement | null = null
  let reviewing = $state(false)
  let historyHabit = $state<Habit | null>(null)
  let resumeBlocked = $derived(reviewing && (session.habitCreateReview !== 'complete' || session.loading || session.offline || !session.habits))

  function open(habit?: Habit, source = newButton) {
    if (!session.account || session.habitDraft) return
    reviewing = false
    trigger = source
    session.setHabitDraft({ accountId: session.account.id, id: habit?.id ?? null, title: habit?.title ?? '', detail: habit?.detail ?? '' })
  }

  function close() {
    reviewing = false
    const refresh = session.habitUnavailable
    session.setHabitDraft(null)
    if (refresh) void session.refreshHabits()
  }

  let editing = $derived(!!session.habitDraft)
  $effect(() => {
    if (!editing) return
    return () => {
      void tick().then(() => {
        if (!session.habitDraft && newButton?.isConnected && document.activeElement === document.body)
          (trigger?.isConnected ? trigger : newButton).focus()
      })
    }
  })
  function checkList() {
    reviewing = true
    void session.checkHabitList()
    void tick().then(() => heading?.focus())
  }

  function openOrResume() {
    if (!session.habitDraft) open()
    else if (!resumeBlocked) reviewing = false
  }
</script>

<header class="page-header">
  <h1 bind:this={heading} tabindex="-1">Habits</h1>
  <button bind:this={newButton} disabled={resumeBlocked} onclick={openOrResume}>
    {session.habitDraft && reviewing ? 'Resume draft' : 'New habit'}
  </button>
</header>
{#if session.habitSuccess}<p class="notice" role="status">{session.habitSuccess}</p>{/if}
{#if session.habitError}<p class="notice" role="alert">{session.habitError}</p>{/if}
{#if reviewing && session.habitDraft}
  {#if session.habitCreateReview === 'required' && !session.loading}
    <button class="secondary" disabled={session.offline} onclick={checkList}>Refresh Habits list</button>
  {/if}
  <button class="secondary" onclick={close}>Cancel draft</button>
{/if}
<HabitList title="Your habits" onEdit={open} onStatus={(habit, status) => session.setHabitStatus(habit.id, status)}
  onHistory={(habit) => historyHabit = historyHabit?.id === habit.id ? null : habit} />
{#if historyHabit}
  <HabitHistory habit={historyHabit} onClose={() => historyHabit = null} />
{/if}
{#if session.habitDraft}
  <HabitEditor draft={session.habitDraft} {reviewing} onClose={close} onCheck={checkList} />
{/if}

<style>
  header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
  h1 { margin: 0; }
</style>
