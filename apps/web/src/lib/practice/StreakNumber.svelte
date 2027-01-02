<!--
  The number of the streak in the day chip and in the day row of the "Today" card, with its motion
  (motion 15 of docs/design-standard/motion.md). streak-motion.svelte.ts gives `change`.

  - With no motion, it is one number. While a motion plays, the number is in a box. The old number
    of a rise is in the markup only while it moves, and a screen reader does not get it.
  - The row of the caller gives `--_wait`: the time from the start of the page view to the start of
    the motion. The words and the flower of the row use the same time.
  - Each number has the class of its place. A page can have the number of the top bar and the
    number of the card, and a test of the motion knows a part by its classes (e2e/lib/motion.ts).
-->
<script lang="ts">
  import type { StreakChange } from './streak';

  let {
    count,
    change,
    place,
  }: {
    count: number;
    change: StreakChange;
    place: 'bar' | 'card';
  } = $props();
</script>

{#if change.kind === 'none'}
  <span class="num">{count}</span>
{:else}
  <span class="num box">
    {#if change.kind === 'rise'}
      <span class="old {place}" aria-hidden="true">{change.from}</span>
    {/if}
    <span class="new {place}">{count}</span>
  </span>
{/if}

<style>
  /* Each digit has the same width, so "in a row" does not move when a digit changes. */
  .num {
    font-variant-numeric: tabular-nums;
  }

  /*
   * Motion 15: the box of the number. It is one line high and as wide as the wider number, and it
   * cuts what is outside it. `clip` keeps the baseline of the text.
   */
  .box {
    display: inline-grid;
    overflow: clip;
  }

  .box > * {
    grid-area: 1 / 1;
    justify-self: end;
  }

  @media (prefers-reduced-motion: no-preference) {
    /* A rise: the old number goes up and out. */
    .old {
      --_motion-to: translateY(-100%);
      --_motion-o: 0;
      animation: to var(--c-motion-leave-step) var(--c-ease-exit) var(--_wait) both;
    }

    /* The new number comes up: at a rise, at a start at 1 and at a change by more than 1. */
    .new {
      --_motion-from: translateY(100%);
      --_motion-o: 0;
      animation: from var(--c-motion-step) var(--c-ease-enter) var(--_wait) both;
    }

    /* At a rise, the new number starts 2 units after the old one. */
    .old + .new {
      animation-delay: calc(var(--c-motion-stagger) * 7);
    }
  }
</style>
