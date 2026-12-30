<!--
  The list of gains of an end, with the lines of stage 2 and the status region
  (docs/design-standard/components/learning.md, "List of gains", "Lines at an end" and "The status
  region of an end"). A lesson end and a review end use this one component.

  - `gainLines` leaves out a line with a count of 0. Then come the goal line, only for a goal that
    the learner reached, and the day line. With no line there is no list.
  - Each line is in the first render. The one part that changes is the streak in view, where the
    motion of the count plays (docs/design-standard/motion.md, named motion 15). The text for a
    screen reader has the new count from the first render: the day line has that text one time,
    not in view, and its parts in view are hidden from a screen reader. The box of that text is
    the box of the line, so a touch or a pointer on the line finds the text.
  - The status region is always there, and it starts empty. It gets the text of the day line one
    time, after the focus is on the title, and only at an end where the count changed.
  - A part that is not in view has its place in a box of this component. Thus it moves with the
    part of the page that scrolls, and it does not make the page longer.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { NO_CHANGE, NO_PRACTICE, type EndPractice } from '../practice/end';
  import type { StreakChange } from '../practice/streak';
  import {
    answersToday,
    dayCountText,
    daysPracticed,
    IN_A_ROW,
    reachedGoal,
  } from '../practice/texts';
  import type { GainLine } from './gains';

  let {
    lines,
    practice = NO_PRACTICE,
    change = NO_CHANGE,
  }: {
    lines: GainLine[];
    /** The day counts of this end. The caller read them before this screen rendered. */
    practice?: EndPractice;
    /** The change of the streak since an end showed it last (`showEndStreak`). */
    change?: StreakChange;
  } = $props();

  /** The centers of the 8 petals of the small flower, around the point 12,12. */
  const PETALS = [
    [18.3, 12],
    [16.45, 16.45],
    [12, 18.3],
    [7.55, 16.45],
    [5.7, 12],
    [7.55, 7.55],
    [12, 5.7],
    [16.45, 7.55],
  ] as const;

  /** The middle dot between the 2 facts of the day line. It does not start a line. */
  const DOT = '\u00a0·';

  /**
   * The time from the render to the text in the status region. The player moves the focus to the
   * title in the task of the render, so the text comes in a later task. It is the wait of the hint
   * line of a step (StepScreen.svelte).
   */
  const ANNOUNCE_MS = 150;

  /**
   * The device permits motion. With reduced motion, or with no answer from the browser, nothing
   * moves, the new count shows at once and no old number is in the markup.
   */
  const moves = window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches === true;
  /** The kind of the change, read one time: an end does not change after its first render. */
  const kind = untrack(() => (practice.streak ? change.kind : 'none'));
  /** The form of the motion: an old number goes out, or only the new number comes in. */
  const motion = !moves || kind === 'none' ? null : kind === 'rise' ? 'rise' : 'enter';
  /** The old number of a rise. It is in the markup only while its motion plays. */
  let old = $state(
    untrack(() => (motion === 'rise' && change.kind === 'rise' ? change.from : null)),
  );

  /** Calls `done` when the motion of the element ends, also when the browser cancels it. */
  function whenMotionEnds(node: HTMLElement, done: () => void) {
    node.addEventListener('animationend', done);
    node.addEventListener('animationcancel', done);
    return {
      destroy() {
        node.removeEventListener('animationend', done);
        node.removeEventListener('animationcancel', done);
      },
    };
  }

  let announcement = $state('');
  onMount(() => {
    const { days, streak } = practice;
    // A second end on the same day is silent, and so is an end with no day line.
    if (kind === 'none' || days === null || !streak) return;
    const timer = setTimeout(() => (announcement = dayCountText(days, streak.count)), ANNOUNCE_MS);
    return () => clearTimeout(timer);
  });

  const hasList = $derived(lines.length > 0 || practice.goal !== null || practice.days !== null);
</script>

<!-- The next element after the list. The day line in view is not in a live region. -->
{#snippet region()}
  <p class="visually-hidden region" role="status">{announcement}</p>
{/snippet}

{#if hasList}
  <!-- The box of the list and of the status region: the region has its place after the list. -->
  <div class="gains-box">
    <!-- The role: a list with no markers is not a list in Safari. -->
    <ul class="gains" role="list">
      {#each lines as line (line.id)}
        <li class="gain">
          <!-- The icon "spark" of the design standard. The words beside it carry the meaning. -->
          <svg class="gain-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z" />
          </svg>
          <span><strong>{line.count}</strong> {line.text}</span>
        </li>
      {/each}
      {#if practice.goal}
        <li class="gain goal">
          <!-- The icon "target" of the design standard. -->
          <svg class="gain-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 11.8v.4" />
          </svg>
          <span>
            <strong>{answersToday(practice.goal.answers)}</strong>
            {reachedGoal(practice.goal.of)}
          </span>
        </li>
      {/if}
      {#if practice.days !== null}
        <li class="gain day" class:rise={motion === 'rise'} class:enter={motion === 'enter'}>
          <!-- The small flower of the skin. It is a decoration, the same for each count. -->
          <svg class="flower" viewBox="0 0 24 24" aria-hidden="true">
            {#each PETALS as [cx, cy] (`${cx} ${cy}`)}<circle {cx} {cy} r="3.1" />{/each}
            <circle cx="12" cy="12" r="3.4" />
          </svg>
          <!--
            One text for a screen reader: "12 days practiced, 5 in a row". It has the new count
            from the first render, and a screen reader reads the line as one part. The text in
            view has the same words, with the middle dot, and with the number that moves.
          -->
          <span class="spoken">{dayCountText(practice.days, practice.streak?.count ?? null)}</span>
          <!-- No white space before the dot: it stays on the line of the first fact. -->
          <span class="day-facts" aria-hidden="true">
            <strong>{daysPracticed(practice.days)}</strong>{#if practice.streak}<span
                class="dot"
                aria-hidden="true"
              >
                {DOT}
              </span>
              <span class="streak">
                <span class="streak-count">
                  {#if old !== null}
                    <span class="old" aria-hidden="true" use:whenMotionEnds={() => (old = null)}>
                      {old}
                    </span>
                  {/if}
                  <span class="new">{practice.streak.count}</span>
                </span>
                <span class="streak-words">{IN_A_ROW}</span>
              </span>{/if}
          </span>
        </li>
      {/if}
    </ul>
    {@render region()}
  </div>
{:else}
  <!-- With no list, the end has no day line, so the region gets no text. Each end has the region. -->
  {@render region()}
{/if}

<style>
  /* The status region is out of the flow. This box holds it, so it moves with the list. */
  .gains-box {
    position: relative;
    width: 100%;
  }

  /* The style sheet of the lesson gives a paragraph with text a margin. */
  .region {
    margin: 0;
  }

  .gains {
    display: grid;
    gap: var(--c-space-2);
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
    text-align: left;
  }

  .gain {
    /* The box of the text for a screen reader of the day line. */
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--c-space-3);
    padding: var(--c-space-2) var(--c-space-3);
    border: var(--c-shape-line) solid var(--s-color-line-soft);
    border-radius: var(--c-shape-radius-small);
    background: var(--s-color-card);
    font-weight: var(--c-type-weight-strong);
    overflow-wrap: anywhere;
  }

  .gain strong {
    font-weight: var(--c-type-weight-title);
  }

  .gain-icon,
  .flower {
    flex: none;
    width: var(--c-icon-size-large);
    height: var(--c-icon-size-large);
  }

  .gain-icon {
    fill: none;
    stroke: var(--s-color-accent-text);
    stroke-width: var(--c-icon-line);
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .flower {
    fill: var(--s-color-deco);
  }

  /*
   * The text of the day line for a screen reader. It is not in view. Its box is the box of the
   * line, on top of the parts in view. Thus a touch or a pointer at each point of the line finds
   * this text, and not a part that a screen reader does not get.
   */
  .spoken {
    position: absolute;
    inset: 0;
    z-index: 1;
    overflow: hidden;
    opacity: 0;
  }

  /*
   * The line breaks between the 2 facts: the second fact is one box, and it goes to the next line
   * as a whole. Only a fact that is wider than the line breaks inside, with large text and long
   * counts. Then no text goes out of the page.
   */
  .streak {
    display: inline-block;
  }

  /*
   * The box of the number of the streak. The 2 numbers of a rise are in one cell, so the box is as
   * wide as the wider one and as high as one line of its text. It has no size in px, and it cuts a
   * number that moves. The digits have one width, so the words after them do not move.
   */
  .streak-count {
    display: inline-grid;
    overflow: clip;
    vertical-align: bottom;
    font-variant-numeric: tabular-nums;
  }

  .streak-count > span {
    grid-area: 1 / 1;
  }

  /*
   * The old number of a rise is in view only while its motion plays. If the motion does not run,
   * for example with a style sheet of the learner that stops each animation, the old number is
   * not on top of the new number.
   */
  .old {
    opacity: 0;
  }

  /* Only `opacity` and `transform` change. Each part ends in its own state. */
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
  }

  /* A part of the count of the streak comes in. Each part gives its own start state. */
  @keyframes streak-in {
    from {
      opacity: var(--_opacity);
      transform: var(--_from);
    }
  }

  /* The old number goes out. It is in view from the start of the end to the end of its motion. */
  @keyframes streak-out {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
      transform: var(--_to);
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    /*
     * The lines rise one after the other, while the pieces of the drawing still move out
     * (motion.md, named motion 10). The last line is in its place after 23.3 gaps.
     */
    .gain {
      animation: rise var(--c-motion-step) var(--c-ease-enter) calc(var(--c-motion-end-gap) * 13)
        both;
    }
    .gain:nth-child(2) {
      animation-delay: calc(var(--c-motion-end-gap) * 15);
    }
    .gain:nth-child(3) {
      animation-delay: calc(var(--c-motion-end-gap) * 17);
    }

    /*
     * The count of the streak (motion.md, named motion 15), the last part of motion 10. It starts
     * after 24 gaps, and it ends 1.5 s after the start of the end. Until then, the line shows the
     * state from which the motion starts.
     */
    .day {
      --_start: calc(var(--c-motion-end-gap) * 24);
    }
    /* The flower is in view from the start. It turns half a turn with the first number. */
    :is(.rise, .enter) .flower {
      --_from: rotate(-180deg);
      --_opacity: 1;
      animation: streak-in var(--c-motion-pop) var(--c-ease-enter) var(--_start) both;
    }
    /* A rise: the old number moves up by the height of its line and out. Then the new one comes. */
    .rise .old {
      --_to: translateY(-100%);
      animation: streak-out var(--c-motion-leave-step) var(--c-ease-exit) var(--_start) both;
    }
    :is(.rise, .enter) .new {
      --_from: translateY(100%);
      --_opacity: 0;
      animation: streak-in var(--c-motion-step) var(--c-ease-enter) var(--_start) both;
    }
    .rise .new {
      animation-delay: calc(var(--_start) + var(--c-motion-end-gap) * 2);
    }
    /*
     * A start at 1, and a change by more than 1: the place of the streak is kept, and the dot and
     * the words fade in while the number comes up. They do not move.
     */
    .enter :is(.dot, .streak-words) {
      --_from: none;
      --_opacity: 0;
      animation: streak-in var(--c-motion-step) var(--c-ease-enter) var(--_start) both;
    }
  }

  /* The small flower is hidden, as its token says. The words carry each count. */
  @media (forced-colors: active) {
    .gain-icon {
      stroke: CanvasText;
    }
    .flower {
      fill: Canvas;
    }
  }
</style>
