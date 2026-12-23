<script lang="ts">
  import { getSession, type HabitDraft } from '#lib/session.ts'
  import { validateHabitWrite } from '../../../../../api/src/schemas/habit.schema.js'

  let { draft, reviewing, onClose, onCheck }: {
    draft: HabitDraft
    reviewing: boolean
    onClose: () => void
    onCheck: () => void
  } = $props()
  const session = getSession()
  let dialog: HTMLDialogElement
  let titleField: HTMLInputElement
  let pending = $derived(session.habitPending)
  let attempted = $state(false)
  let error = $derived(session.habitError)
  let unavailable = $derived(session.habitUnavailable)
  let reviewRequired = $derived(session.habitCreateReview === 'required')
  let validation = $derived(validateHabitWrite({ title: draft.title, detail: draft.detail }))
  let titleError = $derived(validation.titleError)
  let detailError = $derived(validation.detailError)

  $effect(() => {
    if (reviewing) dialog.close()
    else {
      dialog.showModal()
      titleField.focus()
    }
  })

  async function save(event: SubmitEvent) {
    event.preventDefault()
    if (pending || unavailable || session.offline || reviewRequired) return
    attempted = true
    if (titleError || detailError) return
    await session.saveHabit()
  }
</script>

<dialog bind:this={dialog} aria-labelledby="editor-heading" oncancel={(event) => { event.preventDefault(); if (!pending) onClose() }}>
  <h2 id="editor-heading">{draft.id ? 'Edit habit' : 'New habit'}</h2>
  <form onsubmit={save}>
    <label for="habit-title">Title</label>
    <input id="habit-title" bind:this={titleField} value={draft.title} disabled={pending}
      oninput={(event) => session.setHabitDraft({ ...draft, title: event.currentTarget.value })}
      aria-describedby="title-help" aria-invalid={attempted && !!titleError} />
    <small id="title-help">{attempted && titleError ? titleError : '1–80 characters'}</small>
    <label for="habit-detail">Detail (optional)</label>
    <textarea id="habit-detail" rows="4" value={draft.detail} disabled={pending}
      oninput={(event) => session.setHabitDraft({ ...draft, detail: event.currentTarget.value })}
      aria-describedby="detail-help" aria-invalid={attempted && !!detailError}></textarea>
    <small id="detail-help">{attempted && detailError ? detailError : 'Up to 500 characters'}</small>
    {#if attempted && (titleError || detailError)}<p role="alert">{titleError || detailError}</p>{/if}
    {#if session.offline}<p role="status">You’re offline. Reconnect to save your draft.</p>{/if}
    {#if reviewRequired}<p role="alert">The save could not be confirmed. Reconnect and check the refreshed Habits list before retrying.</p>{/if}
    {#if error}<p role="alert">{error}</p>{/if}
    {#if pending}<p role="status">Saving…</p>{/if}
    <div class="actions">
      <button type="button" class="secondary" disabled={pending} onclick={() => onClose()}><span class={unavailable ? 'ui-icon icon-habits' : 'ui-icon icon-cancel'} aria-hidden="true"></span> {unavailable ? 'Return to list' : 'Cancel'}</button>
      {#if reviewRequired}<button type="button" class="secondary" disabled={pending || session.offline} onclick={onCheck}><span class="ui-icon icon-refresh" aria-hidden="true"></span> Check Habits list</button>{/if}
      {#if !unavailable}<button disabled={pending || session.offline || reviewRequired}><span class="ui-icon icon-check" aria-hidden="true"></span> {session.habitCreateReview === 'complete' ? 'Retry create' : 'Save'}</button>{/if}
    </div>
  </form>
</dialog>

<style>
  dialog { box-sizing: border-box; width: min(30rem, 92vw); max-height: 90dvh; padding: 1.5rem; border: 1px solid var(--line); border-radius: 1.2rem; background: #fffffb; color: inherit; }
  dialog::backdrop { background: rgb(18 38 26 / 45%); }
  textarea { width: 100%; padding: .65rem .75rem; border: 1px solid #829481; border-radius: .55rem; font: inherit; resize: vertical; }
  label { display: block; margin-top: .8rem; }
  .actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: .5rem; }
  @media (max-width: 600px) {
    dialog { margin: auto 0 0; width: 100%; max-width: none; border-radius: 1.2rem 1.2rem 0 0; padding-bottom: max(1.25rem, env(safe-area-inset-bottom)); }
  }
</style>
