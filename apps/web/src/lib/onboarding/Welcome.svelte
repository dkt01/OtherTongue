<!--
  The welcome page of the first-run tour (design/OtherTongue-6l7.36, option C, screens 1 and 2):
  one page, no steps. The first run ends with "Start lesson 1" or "Skip to lessons". A page that
  Help opens again ends with "Close". It works offline: it has no network call.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import '../path/path.css';
  import Masthead from '../path/Masthead.svelte';

  let {
    again,
    firstLesson,
    focusOnShow,
    onstart,
    onskip,
    onclose,
  }: {
    /** True when Help opened the page again. It writes no event. */
    again: boolean;
    /** The lesson that "Start lesson 1" opens, or `null` when there is none. */
    firstLesson: string | null;
    /** True after the learner moved here from another page. The first run moves no focus. */
    focusOnShow: boolean;
    onstart: (lessonId: string) => void;
    onskip: () => void;
    onclose: () => void;
  } = $props();

  let heading: HTMLElement;

  onMount(() => {
    document.title = 'Welcome - Other Tongue';
    if (focusOnShow) heading.focus();
  });
</script>

<div class="path">
  <Masthead />
  <main id="content">
    <div class="page welcome">
      <h1 tabindex="-1" bind:this={heading} aria-describedby="welcome-lead">Before you start</h1>
      <p id="welcome-lead" class="muted">Three short ideas.</p>
      <h2>Lessons are short</h2>
      <p>
        Every lesson is open. “Next” marks the lesson that we suggest. Words you answer come back
        later, inside new lessons.
      </p>
      <h2>English letters are fine</h2>
      <p>Type how you would text it. The app accepts the spellings on its list, not only one.</p>
      <p>
        <span lang="te" class="telugu">నమస్కారం</span><br />
        <span lang="te-Latn">namaskaaram</span> or <span lang="te-Latn">namaskaram</span>: both are
        right.
      </p>
      <h2>Help is always here</h2>
      <p>
        Press Help at the top of any main page. It works offline, and you can see this page again
        there.
      </p>
      <div class="welcome-actions">
        {#if again}
          <button type="button" class="button primary" data-focus="close" onclick={onclose}>
            Close
          </button>
        {:else}
          {#if firstLesson}
            <button
              type="button"
              class="button primary"
              data-focus="start"
              onclick={() => onstart(firstLesson)}
            >
              Start lesson 1
            </button>
          {/if}
          <button type="button" class="button" data-focus="skip-tour" onclick={onskip}>
            Skip to lessons
          </button>
        {/if}
      </div>
    </div>
  </main>
</div>

<style>
  .welcome-actions {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-top: 1rem;
  }
  .telugu {
    font-size: 1.5rem;
    line-height: 1.8;
  }
</style>
