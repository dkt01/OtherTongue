<!--
  The note "New: days practiced" (docs/design-standard/components/feedback.md, "Note for a new
  feature"; docs/specs/practice-days.md, section 6). Learn and Script show it in the first page
  view that has the day count in the top bar (`noteView.due` of bar.svelte.ts). It has no button
  and takes no focus, and it is not a live region: a screen reader reads it in the order of the
  page. When it renders, the app writes `dayNoteSeen`. The note stays until the page view ends.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { noteView } from './bar.svelte';
  import SmallFlower from './SmallFlower.svelte';
  import { getPractice } from './store.svelte';

  /**
   * The note was in the page before, in this page view. The page of a lesson on a phone takes the
   * note away, and "Back to the path" brings it back: then it does not come in a second time.
   */
  const again = untrack(() => noteView.entered);

  onMount(() => {
    // The day chip of this page view grows in with the note (TopChips.svelte).
    noteView.entered = true;
    // It never rejects. After a failed write, the note can show again (section 6, rule 6).
    void getPractice().noteShown();
  });
</script>

<p class="day-note" class:again>
  <SmallFlower large />
  <span>
    <strong>New: days practiced.</strong> The count at the top shows the days on which you practiced,
    and the days in a row. You can hide it in Settings.
  </span>
</p>

<style>
  .day-note {
    display: flex;
    gap: var(--c-space-2);
    align-items: flex-start;
    margin: 0;
    padding: var(--c-space-2) var(--c-space-3);
    border-radius: var(--c-shape-radius-small);
    background: var(--s-color-deco-soft);
  }

  /* The note rises 8 px with a fade, 17 units after the start of the page view (motion.md). */
  @media (prefers-reduced-motion: no-preference) {
    .day-note:not(.again) {
      --_motion-from: translateY(8px);
      --_motion-o: 0;
      animation: from var(--c-motion-step) var(--c-ease-enter) calc(var(--c-motion-stagger) * 17)
        both;
    }
  }

  @media (forced-colors: active) {
    .day-note {
      border: var(--c-shape-line) solid CanvasText;
    }
  }
</style>
