<!--
  Lesson start, as a task page (docs/design-standard, chapter 6): the part that scrolls, then the
  action bar. "Back" is left of "Start lesson". It has no header: "Back" leaves the lesson.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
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
    children,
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
    /** The last item of the part that scrolls: "Report a problem". */
    children?: Snippet;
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

<!-- `opens`: the lesson grows in (docs/design-standard/motion.md, motion 2; lesson.css). -->
<div class="panes opens">
  <div class="stim">
    <p class="muted">{lesson.strand === 'script' ? 'Script' : 'Speech'} lesson</p>
    <!-- Between the kicker and the title (docs/design-standard, chapter 8, "A lesson"). -->
    {#if draft}<DraftBanner id={bannerId} />{/if}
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
    <div role="group" aria-label="Helpers"><HelperSwitches {helpers} {ontoggle} /></div>
    {#if showTip}
      <div class="tip">
        <p>
          You can hide the romanization and the English at any time. A quiz question always shows.
          You can also turn sound steps off.
        </p>
        <button type="button" class="btn link" onclick={closeTip}>Got it</button>
      </div>
    {/if}
  </div>
  {@render children?.()}
</div>

<div class="abar">
  <div class="actions">
    <button type="button" class="btn" onclick={onback}>Back</button>
    <button type="button" class="btn primary grow" bind:this={startButton} onclick={onstart}>
      Start lesson
    </button>
  </div>
</div>
