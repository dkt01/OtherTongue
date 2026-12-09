<script lang="ts">
  import { graphemes } from './lib/telugu';

  const word = 'అమ్మ';
  const parts = graphemes(word);

  // The only route besides home. The learning path (bead OtherTongue-6l7.68) will link to it.
  const LESSON_PATH = /^\/lesson\/([a-z0-9-]{1,64})\/?$/;
  let lessonId = $state(LESSON_PATH.exec(location.pathname)?.[1] ?? null);

  function closeLesson() {
    history.replaceState(null, '', '/');
    lessonId = null;
  }
</script>

{#if lessonId}
  <!-- The player, the engine and the Telugu answer rules load only for a lesson. -->
  {#await import('./lib/player/LessonPlayer.svelte')}
    <main><p role="status">Loading lesson…</p></main>
  {:then { default: LessonPlayer }}
    <LessonPlayer {lessonId} onexit={closeLesson} />
  {:catch}
    <main>
      <h1>We could not load this lesson.</h1>
      <p role="alert">Connect to the internet, then try again.</p>
      <button type="button" onclick={() => location.reload()}>Try again</button>
    </main>
  {/await}
{:else}
  <main>
    <h1>Other Tongue</h1>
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
  .unit {
    padding: 0 0.25rem;
    border-bottom: 2px solid currentColor;
    margin-right: 0.25rem;
  }
</style>
