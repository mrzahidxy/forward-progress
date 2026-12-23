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
  let selected = $state<Habit | null>(null)
  let detailsDialog = $state<HTMLDialogElement>()
  let detailsTrigger: HTMLButtonElement | null = null
  const selectedHabit = $derived(session.habits?.find(habit => habit.id === selected?.id) ?? selected)

  async function showDetails(habit: Habit, button: HTMLButtonElement) {
    selected = habit
    detailsTrigger = button
    await tick()
    detailsDialog?.showModal()
  }

  function closeDetails() {
    detailsDialog?.close()
    selected = null
    void tick().then(() => (detailsTrigger?.isConnected ? detailsTrigger : newButton)?.focus())
  }

  function editSelected() {
    if (!selectedHabit) return
    const habit = selectedHabit
    const source = detailsTrigger ?? newButton
    closeDetails()
    open(habit, source)
  }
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
  <div><p class="eyebrow">Your daily practice</p><h1 bind:this={heading} tabindex="-1">Your habits</h1><p>The small things you return to.</p></div>
  <button bind:this={newButton} disabled={resumeBlocked} onclick={openOrResume}><span class="ui-icon icon-add" aria-hidden="true"></span>
    {session.habitDraft && reviewing ? 'Resume draft' : 'New habit'}
  </button>
</header>
{#if session.habitSuccess}<p class="notice" role="status">{session.habitSuccess}</p>{/if}
{#if session.habitError}<p class="notice" role="alert">{session.habitError}</p>{/if}
{#if reviewing && session.habitDraft}
  {#if session.habitCreateReview === 'required' && !session.loading}
    <button class="secondary" disabled={session.offline} onclick={checkList}><span class="ui-icon icon-refresh" aria-hidden="true"></span> Refresh Habits list</button>
  {/if}
  <button class="secondary" onclick={close}><span class="ui-icon icon-cancel" aria-hidden="true"></span> Cancel draft</button>
{/if}
<HabitList title="Your habits" onEdit={open} onDetails={showDetails} onStatus={(habit, status) => session.setHabitStatus(habit.id, status)}
  onHistory={(habit) => historyHabit = historyHabit?.id === habit.id ? null : habit} />
{#if historyHabit}
  <HabitHistory habit={historyHabit} />
{/if}
{#if selectedHabit}
  <dialog bind:this={detailsDialog} class="details" aria-labelledby="details-title" oncancel={(event) => { event.preventDefault(); closeDetails() }}>
    <header><div><p class="eyebrow">Daily habit · {selectedHabit.status}</p><h2 id="details-title">{selectedHabit.title}</h2>{#if selectedHabit.detail}<p>{selectedHabit.detail}</p>{/if}</div><button class="secondary dialog-close" aria-label="Close habit details" title="Close" onclick={closeDetails}><span class="ui-icon icon-close" aria-hidden="true"></span></button></header>
    <section aria-labelledby="actions-title"><h3 id="actions-title">Actions</h3><p>Manage this habit.</p><div class="action-grid">
      {#if selectedHabit.status !== 'archived'}
        <button class="secondary" disabled={!!session.habitDraft || session.habitLifecyclePending} onclick={editSelected}><span class="ui-icon icon-edit" aria-hidden="true"></span> Edit</button>
        <button class="secondary" disabled={session.habitLifecyclePending || session.offline} onclick={() => session.setHabitStatus(selectedHabit!.id, selectedHabit!.status === 'paused' ? 'active' : 'paused')}><span class={selectedHabit.status === 'paused' ? 'ui-icon icon-play' : 'ui-icon icon-pause'} aria-hidden="true"></span> {selectedHabit.status === 'paused' ? 'Resume' : 'Pause'}</button>
        <button class="secondary" disabled={session.habitLifecyclePending || session.offline} onclick={() => session.setHabitStatus(selectedHabit!.id, 'archived')}><span class="ui-icon icon-archive" aria-hidden="true"></span> Archive</button>
      {:else}
        <button class="secondary" disabled={session.habitLifecyclePending || session.offline} onclick={() => session.setHabitStatus(selectedHabit!.id, 'active')}><span class="ui-icon icon-restore" aria-hidden="true"></span> Restore</button>
      {/if}
    </div></section>
    <section class="history-section" aria-labelledby="details-history-title"><h3 id="details-history-title">History</h3><p>Your recent activity</p>{#key selectedHabit.id}<HabitHistory habit={selectedHabit} />{/key}</section>
  </dialog>
{/if}
{#if session.habitDraft}
  <HabitEditor draft={session.habitDraft} {reviewing} onClose={close} onCheck={checkList} />
{/if}

<style>
  header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
  h1 { margin: 0; }
  .details { box-sizing: border-box; width: min(32rem, 94vw); max-height: min(44rem, 90dvh); overflow-y: auto; overscroll-behavior: contain; padding: 1.25rem; border: 1px solid var(--line); border-radius: 1.25rem; color: inherit; background: #fcfdf9; overflow-wrap: anywhere; }
  .details::backdrop { background: rgb(32 59 44 / 35%); }
  .details header { align-items: flex-start; }
  .details h3 { font: 1.4rem Georgia, serif; margin: 0; }
  .details section { margin-top: 1.25rem; }
  .eyebrow { margin: 0 0 .5rem; text-transform: uppercase; font-size: .7rem; letter-spacing: .14em; }
  .dialog-close { flex: 0 0 2.5rem; width: 2.5rem; height: 2.5rem; min-height: 2.5rem; padding: 0; }
  .action-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; margin-top: .75rem; }
  .action-grid button { display: flex; align-items: center; justify-content: center; gap: .3rem; min-width: 0; padding: .5rem .25rem; text-align: center; border-color: var(--line); background: white; font-size: .75rem; }
  .action-grid button span { flex: 0 0 auto; width: 1rem; text-align: center; font-size: .9rem; }
  .history-section { border-top: 1px solid var(--line); padding-top: 1rem; }
  @media (max-width: 35rem) { .details { width: 100%; max-width: none; max-height: 90dvh; margin: auto 0 0; padding: 1rem 1rem max(1rem, env(safe-area-inset-bottom)); border-radius: 1.25rem 1.25rem 0 0; } }
</style>
