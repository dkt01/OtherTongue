<!--
  The chips of the top bar: the day chip (the days practiced, then the streak) and the goal chip
  (docs/design-standard/components/learning.md, "Day chip", "Goal chip" and "The chips in the top
  bar"). PageShell.svelte loads this file on demand and gives it the place of the page.

  - A chip is text. It is not a link, it takes no focus and it has no `aria-label`. The text for a
    screen reader is the text in view: "12 days practiced, 5 in a row". The comma is not in view.
  - No live region: only an end screen says a change of the count (spec practice-days.md,
    section 5, "Screen reader").
  - The forms of a chip come from CSS only. Each word is in view at each width.
  - bar.svelte.ts decides if this page view shows the chips, and which motion plays (motion 15 of
    docs/design-standard/motion.md). The old number of a rise is in the markup only while it moves.
-->
<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { syncStore } from '../sync/store.svelte';
  import { createBar, noteView } from './bar.svelte';
  import { daysText, goalText, RING_RADIUS, ringDash } from './bar-text';
  import SmallFlower from './SmallFlower.svelte';
  import { getPractice } from './store.svelte';

  let {
    place,
    content,
    loads,
    waited,
  }: {
    /** The place of the page. A new place starts a page view. */
    place: string;
    /** The content of the page is in view. False while the page shows its loading blocks. */
    content: boolean;
    /** The page has a load step that gives its events to the practice store. */
    loads: boolean;
    /** The page shell was there before this code. Then the content can be in view before the chips. */
    waited: boolean;
  } = $props();

  const store = getPractice();
  const bar = untrack(() => createBar({ store, loads, late: waited && content }));

  // Before the page draws, so that the chips and the content are in the same paint.
  $effect.pre(() => {
    const at = content ? place : null;
    untrack(() => bar.view(at));
  });
  onDestroy(bar.leave);

  $effect(() => {
    const { version, syncing } = syncStore;
    untrack(() => bar.sync(version, syncing));
  });

  const view = $derived(bar.live ? store.view : null);

  $effect(() => {
    const streak = view?.streak ?? null;
    untrack(() => bar.inView(streak));
  });

  /**
   * In the page view that shows the note, the chip grows in as one part (motion.md, rule 12). The
   * class stays until the page view ends, so the chip does not grow in a second time.
   */
  const fresh = $derived(noteView.entered);
  const change = $derived(fresh ? { kind: 'none' as const } : bar.change);

  function back() {
    if (document.visibilityState === 'visible') bar.back();
  }

  /** The flower moves longest, so its end is the end of the motion. */
  function motionEnd(event: AnimationEvent) {
    if ((event.target as Element).classList.contains('small-flower')) bar.rest();
  }
</script>

<svelte:document onvisibilitychange={back} />
<!-- A page from the back-forward cache gets no `visibilitychange`. -->
<svelte:window onpageshow={(event) => event.persisted && back()} />

{#if view && (view.days !== null || view.goal)}
  <div class="stats">
    {#if view.days !== null}
      {@const streak = view.streak}
      <p
        class="stat day"
        class:two={streak}
        class:fresh
        class:rise={change.kind === 'rise'}
        class:enter={change.kind === 'start' || change.kind === 'other'}
        onanimationend={motionEnd}
      >
        <SmallFlower />
        <!-- The comma has no space before it. A space or a line break between 2 parts is a space
             of the text. -->
        <span class="sl">
          <strong>{daysText(view.days)}</strong>
          <span>practiced</span>{#if streak}<span class="comma">,</span>
            <span class="sep" aria-hidden="true">·</span>
            <span class="k">
              {#if change.kind === 'none'}
                <span class="num">{streak.count}</span>
              {:else}
                <span class="num box">
                  {#if change.kind === 'rise'}
                    <span class="old" aria-hidden="true">{change.from}</span>
                  {/if}
                  <span class="new">{streak.count}</span>
                </span>
              {/if}
              <span class="words">in a row</span>
            </span>
          {/if}
        </span>
      </p>
    {/if}
    {#if view.goal}
      {@const { answers, of } = view.goal}
      <p class="stat goal">
        <svg class="ring" viewBox="0 0 40 40" aria-hidden="true">
          <circle class="track" cx="20" cy="20" r={RING_RADIUS} />
          <!-- The fill starts at the top and goes clockwise. -->
          <circle
            class="fill"
            cx="20"
            cy="20"
            r={RING_RADIUS}
            stroke-dasharray={ringDash(answers, of)}
            transform="rotate(-90 20 20)"
          />
        </svg>
        <span class="sl">
          <strong>{goalText(answers, of)}</strong>
          <span class="k">answers today</span>
        </span>
      </p>
    {/if}
  </div>
{/if}

<style>
  /* The group is at the right of the bar, before "Help". A chip with no room goes below. */
  .stats {
    display: flex;
    flex: 1 1 0;
    flex-wrap: wrap;
    gap: var(--c-space-1);
    justify-content: flex-end;
    min-width: min-content;
  }

  /*
   * A pill with no fixed width. Its base width is the width of its narrow form (`min-content`),
   * and it grows to its wide form (`max-content`). No script measures the row.
   */
  .stat {
    display: inline-flex;
    flex: 1 1 min-content;
    gap: var(--c-space-1);
    align-items: center;
    max-width: max-content;
    min-height: var(--c-size-target);
    margin: 0;
    padding: var(--c-space-1) var(--c-space-2);
    border: var(--c-shape-line) solid var(--s-color-line-soft);
    border-radius: var(--c-shape-radius-chip);
    background: var(--s-color-card);
    color: var(--s-color-text);
    font-weight: var(--c-type-weight-control);
  }

  /* On a phone: the count in the small size, and each other word in the micro size. */
  .sl {
    display: block;
    color: var(--s-color-text-muted);
    font-size: var(--c-type-size-micro);
    font-weight: var(--c-type-weight-strong);
    line-height: var(--c-type-leading-title);
  }

  .sl strong {
    color: var(--s-color-text);
    font-size: var(--c-type-size-small);
    font-weight: var(--c-type-weight-control);
    white-space: nowrap;
  }

  /* One fact: "12 days", then "practiced". The goal chip: "14 of 20", then "answers today". */
  .day:not(.two) strong,
  .goal strong {
    display: block;
  }

  /* 2 facts: "practiced" is beside "12 days" if the row has room. The streak has its own line. */
  .day .k {
    display: block;
    width: fit-content;
    white-space: nowrap;
  }

  /*
   * The comma is for a screen reader only. It stays in the line of the text, so a screen reader
   * reads the chip as one sentence. A part that is out of the line (`.visually-hidden`) is a block
   * of its own for some screen readers.
   */
  .comma {
    font-size: 0;
  }

  .sep {
    display: none;
  }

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

  .ring {
    flex: none;
    width: var(--c-icon-size-large);
    height: var(--c-icon-size-large);
    fill: none;
    stroke-width: 4;
  }

  .track {
    stroke: var(--s-color-track);
  }

  .fill {
    stroke: var(--s-color-accent);
    stroke-linecap: round;
  }

  /* Desktop: one line in the body size. */
  :global(.path.wide) .stat {
    padding-inline: var(--c-space-3);
    white-space: nowrap;
  }

  :global(.path.wide) .sl,
  :global(.path.wide) .sl strong {
    display: inline;
    color: var(--s-color-text);
    font-size: var(--c-type-size-body);
    font-weight: var(--c-type-weight-control);
  }

  :global(.path.wide) .day .k,
  :global(.path.wide) .sep {
    display: inline;
  }

  @media (prefers-reduced-motion: no-preference) {
    /* The times start 5 units after the start of the page view (motion.md, rule 10). */
    .stat {
      --_wait: calc(var(--c-motion-stagger) * 5);
    }

    /* A rise: the old number goes up and out. The new number starts 2 units later. */
    .rise .old {
      --_motion-to: translateY(-100%);
      --_motion-o: 0;
      animation: to var(--c-motion-leave-step) var(--c-ease-exit) var(--_wait) both;
    }

    .rise .new,
    .enter .new {
      --_motion-from: translateY(100%);
      --_motion-o: 0;
      animation: from var(--c-motion-step) var(--c-ease-enter) var(--_wait) both;
    }

    .rise .new {
      animation-delay: calc(var(--c-motion-stagger) * 7);
    }

    /* A start at 1 and a change by more than 1: the words and the dot fade in. Their place is kept. */
    .enter :is(.words, .sep) {
      animation: fade var(--c-motion-step) var(--c-ease-enter) var(--_wait) both;
    }

    /* The flower turns half a turn, with the first number that moves. */
    :is(.rise, .enter) :global(.small-flower) {
      --_motion-from: rotate(-180deg);
      --_motion-o: 1;
      animation: from var(--c-motion-pop) var(--c-ease-enter) var(--_wait) both;
    }

    /* With the note "New: days practiced": the chip grows in, and its flower turns. */
    .fresh {
      --_motion-from: scale(0.4);
      --_motion-o: 0;
      animation: from var(--c-motion-pop) var(--c-ease-pop) var(--_wait) both;
    }

    .fresh :global(.small-flower) {
      --_motion-from: rotate(-180deg);
      --_motion-o: 1;
      animation: from var(--c-motion-end) var(--c-ease-enter) calc(var(--c-motion-stagger) * 7) both;
    }
  }

  @media (forced-colors: active) {
    .stat {
      border-color: CanvasText;
    }

    .track {
      stroke: GrayText;
    }

    .fill {
      stroke: Highlight;
    }
  }
</style>
