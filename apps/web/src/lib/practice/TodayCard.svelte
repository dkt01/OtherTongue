<!--
  The "Today" card of Learn on desktop (docs/design-standard/components/learning.md, '"Today"
  card'): the title, the goal row, the day row and the last line. Home.svelte shows it in the side
  column, in a page view that shows the chips of the top bar (`todayCardNow` of ../path/load.ts).

  - The card reads the store of the chips, so the 2 places show the same numbers.
  - No part is a control, and the card has no live region: only an end screen says a change of
    the count (docs/specs/practice-days.md, section 5, "Screen reader").
  - The text for a screen reader is the text in view: "12 days practiced, 5 in a row". The comma
    is not in view. The ring and the flower are decorations.
  - The streak is the third line of the day row. card.svelte.ts decides its motion (motion 15 of
    docs/design-standard/motion.md): only the number moves, and the flower does not turn. The old
    number of a rise is in the markup only while it moves.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { viewStartsNow } from './bar.svelte';
  import { goalText } from './bar-text';
  import { createCard } from './card.svelte';
  import { lastFacts } from './card-text';
  import DayFlower from './DayFlower.svelte';
  import GoalRing from './GoalRing.svelte';
  import { getPractice } from './store.svelte';
  import { ANSWERS_TODAY, daysText, IN_A_ROW, PRACTICED } from './texts';

  let {
    inReview,
    done,
    total,
  }: {
    /** The items that have a review state. */
    inReview: number;
    /** The lessons that are done now, and all the lessons of the pack. */
    done: number;
    total: number;
  } = $props();

  const id = $props.id();
  const store = getPractice();
  const card = createCard({ store, fresh: viewStartsNow() });

  const view = $derived(store.view);
  const change = $derived(card.change);
  const facts = $derived(lastFacts(inReview, done, total));

  $effect(() => {
    const streak = view.streak;
    untrack(() => card.inView(streak));
  });

  /** The new number moves longest, so its end is the end of the motion. */
  function motionEnd(event: AnimationEvent) {
    if ((event.target as Element).classList.contains('in')) card.rest();
  }

  /**
   * A motion that the browser cancels is at its end too. The device can start to ask for reduced
   * motion while the number moves: without this, the old number stays on top of the new one.
   */
  function onCancel(row: HTMLElement) {
    row.addEventListener('animationcancel', motionEnd);
    return () => row.removeEventListener('animationcancel', motionEnd);
  }
</script>

{#if view.card}
  <section class="plain-card today" aria-labelledby="{id}-title">
    <h2 id="{id}-title">Today</h2>
    {#if view.goal}
      {@const { answers, of } = view.goal}
      <p class="row goal">
        <GoalRing {answers} {of} card />
        <span class="text">
          <strong>{goalText(answers, of)}</strong>
          <span class="quiet">{ANSWERS_TODAY}</span>
        </span>
      </p>
    {/if}
    {#if view.days !== null}
      {@const streak = view.streak}
      <p
        class="row day"
        class:rise={change.kind === 'rise'}
        class:enter={change.kind === 'start' || change.kind === 'other'}
        onanimationend={motionEnd}
        {@attach onCancel}
      >
        <DayFlower />
        <!-- The comma has no space before it. A line break between 2 parts is a space of the
             text. -->
        <span class="text">
          <strong>{daysText(view.days)}</strong>
          <span class="quiet">{PRACTICED}</span>{#if streak}<span class="comma">,</span>
            <span class="k">
              {#if change.kind === 'none'}
                <span class="num">{streak.count}</span>
              {:else}
                <span class="num box">
                  {#if change.kind === 'rise'}
                    <span class="out" aria-hidden="true">{change.from}</span>
                  {/if}
                  <span class="in">{streak.count}</span>
                </span>
              {/if}
              <span class="tail">{IN_A_ROW}</span>
            </span>
          {/if}
        </span>
      </p>
    {/if}
    {#if facts.length > 0}
      <!-- The middle dot is not for a screen reader: it reads a comma that is not in view. -->
      <p class="last">
        <span class="fact">
          {facts[0]}{#if facts[1]}<span class="comma">,</span>
            <span aria-hidden="true">·</span>{/if}
        </span>
        {#if facts[1]}<span class="fact">{facts[1]}</span>{/if}
      </p>
    {/if}
  </section>
{/if}

<style>
  /* A card of the home page (`.plain-card` of ../path/path.css), with the edge of a line. */
  section.today {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--c-space-3);
    border-width: var(--c-shape-line);
  }

  .today h2,
  .today p {
    margin: 0;
  }

  .today h2 {
    font-size: var(--c-type-size-section);
    font-weight: var(--c-type-weight-control);
    line-height: var(--c-type-leading-section);
  }

  /*
   * The drawing, then the text. Both are centered on the height of the row. With large text the
   * side column can be too narrow for both: the text then goes below the drawing, so each word
   * stays in the card.
   */
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-1) var(--c-space-3);
    align-items: center;
  }

  .text {
    display: block;
    min-width: 0;
  }

  /* "14 of 20" and "12 days". The words below them have the size of the body. */
  .text strong {
    display: block;
    font-size: var(--c-type-size-question);
    font-weight: var(--c-type-weight-title);
    line-height: var(--c-type-leading-title);
  }

  .quiet,
  .last {
    color: var(--s-color-text-muted);
  }

  /* The streak: the third line of the day row. */
  .k {
    display: block;
    width: fit-content;
    color: var(--s-color-text);
    font-weight: var(--c-type-weight-control);
  }

  /*
   * The comma is for a screen reader only. It stays in the line of the text, so a screen reader
   * reads the row as one sentence (TopChips.svelte has the reason).
   */
  .comma {
    font-size: 0;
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

  .last {
    font-size: var(--c-type-size-small);
  }

  /*
   * The line breaks between its 2 facts, and the middle dot stays at the end of the first fact. A
   * fact breaks only if it is wider than the line.
   */
  .fact {
    display: inline-block;
  }

  @media (prefers-reduced-motion: no-preference) {
    /* The times start 5 units after the start of the page view (motion.md, rule 10). */
    .day {
      --_wait: calc(var(--c-motion-stagger) * 5);
    }

    /* A rise: the old number goes up and out. The new number starts 2 units later. */
    .rise .out {
      --_motion-to: translateY(-100%);
      --_motion-o: 0;
      animation: to var(--c-motion-leave-step) var(--c-ease-exit) var(--_wait) both;
    }

    .rise .in,
    .enter .in {
      --_motion-from: translateY(100%);
      --_motion-o: 0;
      animation: from var(--c-motion-step) var(--c-ease-enter) var(--_wait) both;
    }

    .rise .in {
      animation-delay: calc(var(--c-motion-stagger) * 7);
    }

    /* A start at 1 and a change by more than 1: the words fade in. Their place is kept. */
    .enter .tail {
      animation: fade var(--c-motion-step) var(--c-ease-enter) var(--_wait) both;
    }
  }

  @media (forced-colors: active) {
    section.today {
      border-color: CanvasText;
    }
  }
</style>
