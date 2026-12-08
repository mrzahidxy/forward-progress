<script lang="ts">
  import { getSession } from './session'

  let { title }: { title: string } = $props()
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
          <li><strong>{habit.title}</strong>{#if habit.detail}<p>{habit.detail}</p>{/if}</li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}
