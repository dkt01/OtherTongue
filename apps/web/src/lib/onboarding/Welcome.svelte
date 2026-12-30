<!--
  The welcome page of the first-run tour (design/OtherTongue-6l7.36, option C, screens 1 and 2,
  with the look of design/OtherTongue-cdta.1, option B, screen 11a): one page, no steps. The first
  run ends with "Start lesson 1" or "Skip to lessons". A page that Help opens again ends with
  "Close". It works offline: it has no network call.
-->
<script lang="ts">
  import ReportEntry from '../report/ReportEntry.svelte';
  import { onMount } from 'svelte';
  import '../path/path.css';
  import { plainClick } from '../path/plain-click';
  import Masthead from '../path/Masthead.svelte';

  /** The first run ends in a lesson or in the list. A page that Help opens again ends with "Close". */
  type Mode =
    | {
        kind: 'first-run';
        /** The lesson that "Start lesson 1" opens, or `null` when there is none. */
        firstLesson: string | null;
        onstart: (lessonId: string) => void;
        onskip: () => void;
      }
    | { kind: 'again'; onclose: () => void };

  let {
    mode,
    focusOnShow,
  }: {
    mode: Mode;
    /** True after the learner moved here from another page. The first run moves no focus. */
    focusOnShow: boolean;
  } = $props();

  let heading: HTMLElement;

  onMount(() => {
    document.title = 'Welcome - Other Tongue';
    if (focusOnShow) heading.focus();
  });
  const skipToContent = () => document.getElementById('content')?.focus();
</script>

<div class="path">
  <a class="button skip" href="#content" onclick={plainClick(skipToContent)}>Skip to content</a>
  <Masthead />
  <main id="content" tabindex="-1">
    <div class="page welcome">
      <h1 tabindex="-1" bind:this={heading}>Before you start</h1>
      <h2>Lessons are short</h2>
      <p>
        Every lesson is open. “Next” marks the lesson that we suggest. Words you answer come back
        later, inside new lessons.
      </p>
      <h2>English letters are fine</h2>
      <p>Type how you would text it. The app accepts the spellings on its list, not only one.</p>
      <p class="tip">
        <span lang="te" class="telugu">నమస్కారం</span><br />
        <span lang="te-Latn">namaskaaram</span> or <span lang="te-Latn">namaskaram</span>: both are
        right.
      </p>
      <h2>Help is always here</h2>
      <p>
        Press Help at the top of any main page. It works offline, and you can see this tour again
        there.
      </p>
      <div class="welcome-actions">
        {#if mode.kind === 'again'}
          <button type="button" class="button big primary" onclick={mode.onclose}>Close</button>
        {:else}
          {@const { firstLesson, onstart, onskip } = mode}
          {#if firstLesson}
            <button type="button" class="button big primary" onclick={() => onstart(firstLesson)}>
              Start lesson 1
            </button>
          {/if}
          <button type="button" class="button big" onclick={onskip}>Skip to lessons</button>
        {/if}
      </div>
    </div>
    <ReportEntry place={{ screen: 'other' }} />
  </main>
</div>

<style>
  /* The page has one column of text. Its sides do not grow with the text. */
  .welcome {
    max-width: var(--c-layout-width-page);
    padding: var(--c-space-2) min(var(--c-space-4), 16px) var(--c-space-6);
  }
  /* The top bar has no line below it: the page has no other part to divide from it. */
  .path > :global(.masthead) {
    padding-inline: min(var(--c-space-4), 16px);
    border-bottom: 0;
  }
  h2 {
    margin: var(--c-space-4) 0 0;
    font-size: var(--c-type-size-section);
    font-weight: var(--c-type-weight-strong);
    line-height: var(--c-type-leading-section);
  }
  /* The example of a fact, in a box. Its sides do not grow with the text. The word reads the
     width of the box as 100cqi. */
  .tip {
    container-type: inline-size;
    margin: var(--c-space-2) 0;
    padding: var(--c-space-2) min(var(--c-space-4), 16px) var(--c-space-3);
    border-radius: var(--c-shape-radius-small);
    background: var(--s-color-surface);
  }
  /* With large text on a narrow screen, the size follows the box, so that the word stays whole
     (docs/design-standard/type.md, "Script sizes"). */
  .telugu {
    font-size: min(var(--c-script-size-list), 16cqi);
    line-height: 1.7;
  }
  /* Forced colors paint no fill: the box has an edge. */
  @media (forced-colors: active) {
    .tip {
      border: var(--c-shape-line-thin) solid CanvasText;
    }
  }
  /* The 2 buttons are side by side. With no room, the second button goes below the first. */
  .welcome-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-3);
    margin-top: var(--c-space-6);
  }
  @media (min-width: 48rem) {
    .welcome {
      padding: var(--c-space-4) min(var(--c-space-8), 32px) var(--c-space-8);
    }
    .path > :global(.masthead) {
      padding-inline: min(var(--c-space-8), 32px);
    }
  }
</style>
