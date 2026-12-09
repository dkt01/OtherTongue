<script lang="ts">
  import { tick } from 'svelte';
  import { graphemes } from './lib/telugu';

  const word = 'అమ్మ';
  const parts = graphemes(word);

  // The only route besides home. The learning path (bead OtherTongue-6l7.68) will link to it.
  const LESSON_PATH = /^\/lesson\/([a-z0-9-]{1,64})\/?$/;
  const lessonInPath = () => LESSON_PATH.exec(location.pathname)?.[1] ?? null;
  let lessonId = $state(lessonInPath());
  let homeHeading = $state<HTMLElement>();

  /** The lesson goes away with the focused control, so the focus moves to the home heading. */
  async function showHome() {
    lessonId = null;
    await tick();
    homeHeading?.focus();
  }

  function closeLesson() {
    history.replaceState(null, '', '/');
    void showHome();
  }

  /** Back and forward between the home screen and a lesson. The player handles its own steps. */
  function followAddress() {
    const id = lessonInPath();
    if (id === lessonId) return;
    if (id) lessonId = id;
    else void showHome();
  }

  const focusOnShow = (node: HTMLElement) => node.focus();
</script>

<svelte:window onpopstate={followAddress} />

{#if lessonId}
  <!-- The player, the engine and the Telugu answer rules load only for a lesson. -->
  {#key lessonId}
    {#await import('./lib/player/LessonPlayer.svelte')}
      <main><p role="status">Loading lesson…</p></main>
    {:then { default: LessonPlayer }}
      <LessonPlayer {lessonId} onexit={closeLesson} />
    {:catch}
      <main>
        <h1 tabindex="-1" use:focusOnShow>We could not load this lesson.</h1>
        <p role="alert">Connect to the internet, then try again.</p>
        <div class="actions">
          <button type="button" onclick={() => location.reload()}>Try again</button>
          <button type="button" onclick={closeLesson}>Back to the path</button>
        </div>
      </main>
    {/await}
  {/key}
{:else}
  <main>
    <h1 tabindex="-1" bind:this={homeHeading}>Other Tongue</h1>
    <p>Learn real-world Telugu. This is the Phase 0 app shell.</p>
    <p>
      <span lang="te">{word}</span> (amma, "mother") has {parts.length} written units:
      {#each parts as part, i (i)}
        <span lang="te" class="unit">{part}</span>
      {/each}
    </p>
  </main>
{/if}

<style>
  main {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.5rem;
  }
  p {
    color: var(--muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  /* Not the button style of lesson.css: that file loads with the player, which failed here. */
  button {
    font: inherit;
    color: var(--fg);
    background: var(--bg);
    min-height: 44px;
    padding: 0.375rem 0.875rem;
    border: 1px solid currentColor;
    border-radius: 10px;
    cursor: pointer;
  }
  .unit {
    padding: 0 0.25rem;
    border-bottom: 2px solid currentColor;
    margin-right: 0.25rem;
  }
</style>
