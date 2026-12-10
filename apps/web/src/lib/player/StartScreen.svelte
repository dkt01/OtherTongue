<!-- Lesson start. "Back" is left of "Start lesson" (design option C). -->
<script lang="ts">
  import type { Lesson } from '../lesson/types';
  import DraftBanner from './DraftBanner.svelte';
  import HelperSwitches, { type Helpers } from './HelperSwitches.svelte';

  let {
    draft,
    lesson,
    steps,
    usesSound,
    helpers,
    ontoggle,
    showTip,
    ontipseen,
    onstart,
    onback,
  }: {
    draft: boolean;
    lesson: Lesson;
    steps: number;
    usesSound: boolean;
    helpers: Helpers;
    ontoggle: (name: keyof Helpers) => void;
    showTip: boolean;
    ontipseen: () => void;
    onstart: () => void;
    onback: () => void;
  } = $props();

  const bannerId = $props.id();
  const words = $derived(lesson.new_items.length);
  let startButton: HTMLButtonElement;

  /** The tip and its button go away, so the focus moves to the next control. */
  function closeTip() {
    startButton.focus();
    ontipseen();
  }
</script>

{#if draft}<DraftBanner id={bannerId} />{/if}
<div class="panes">
  <div class="stim">
    <p class="muted">{lesson.strand === 'script' ? 'Script' : 'Speech'} lesson</p>
    <!-- The focus starts here, after the banner, so the description makes a screen reader say it. -->
    <h1 tabindex="-1" aria-describedby={draft ? bannerId : undefined}>{lesson.title_en}</h1>
    <ul>
      {#if words > 0}<li>{words} new {words === 1 ? 'word' : 'words'}</li>{/if}
      <li>{steps} {steps === 1 ? 'step' : 'steps'}</li>
      {#if usesSound}<li>Some steps use sound. Each one has a skip.</li>{/if}
      <li>Works offline</li>
    </ul>
  </div>
  <div class="resp">
    <h2>Before you start</h2>
    <HelperSwitches {helpers} {ontoggle} />
    {#if showTip}
      <div class="tip">
        <p>
          You can hide the romanization and the English at any time. A quiz question always shows.
          You can also turn sound steps off.
        </p>
        <button type="button" class="btn link" onclick={closeTip}>Got it</button>
      </div>
    {/if}
    <div class="actions">
      <button type="button" class="btn" onclick={onback}>Back</button>
      <button type="button" class="btn primary grow" bind:this={startButton} onclick={onstart}>
        Start lesson
      </button>
    </div>
  </div>
</div>
