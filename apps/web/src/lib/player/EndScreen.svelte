<!--
  Lesson end (docs/design-standard, template "End"): the draft banner, the drawing of the skin,
  the title, "Welcome back." after 7 or more missed days, the counts of this run, the list of
  gains with the lines of the day counts, the table of words, the install box, "Report a problem"
  and the 2 buttons. The buttons are in the action bar of the lesson layout. v1 has no pass mark.
  The buttons are there from the start: no motion holds them back. The screen reads no data: the
  player gives each value before the screen renders, and nothing comes in later.
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { NO_CHANGE, NO_PRACTICE, type EndPractice } from '../practice/end';
  import type { StreakChange } from '../practice/streak';
  import { WELCOME_BACK } from '../practice/texts';
  import InstallSteps from '../pwa/InstallSteps.svelte';
  import DraftBanner from './DraftBanner.svelte';
  import Gains from './Gains.svelte';
  import { gainLines, type ReviewKind } from './gains';
  import type { ItemView } from './items';
  import Marigold from './Marigold.svelte';
  import { ignoreKeyRepeat } from './press';
  import { scrollFromBar } from './reveal';
  import { hasLongWords, tabStopWhenScrolls } from './word-table';

  let {
    draft,
    summary,
    words,
    newInReview,
    practice = NO_PRACTICE,
    change = NO_CHANGE,
    install = false,
    onpath,
    onagain,
    children,
  }: {
    draft: boolean;
    summary: string;
    words: ItemView[];
    /**
     * The kind of each item that this run put into review. The player read them before this screen
     * rendered.
     */
    newInReview: ReviewKind[];
    /** The day counts after this run. The player read them before this screen rendered. */
    practice?: EndPractice;
    /** The change of the streak since an end showed it last. */
    change?: StreakChange;
    /** The install box shows. The player decided before this screen rendered. */
    install?: boolean;
    onpath: () => void;
    onagain: () => void;
    /** "Report a problem". */
    children?: Snippet;
  } = $props();

  let boxOpen = $state(true);
  let pathButton: HTMLButtonElement;
  /**
   * The box goes away: the main button in the action bar takes the focus. The heading is above the
   * table of words, so the focus does not go back to it.
   */
  function closeBox() {
    boxOpen = false;
    pathButton.focus();
  }

  let root: HTMLElement;
  let scroller = $state<HTMLElement>();
  onMount(() => {
    // The step before can leave the page scrolled down. The end starts at its top, so that the
    // drawing and the title are in view.
    if (root.getBoundingClientRect().top < 0) {
      root.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  });

  const long = $derived(hasLongWords(words.map((word) => word.script)));
</script>

<!-- The part that scrolls, with "Report a problem" as its last item. -->
<div class="panes end-panes" bind:this={scroller}>
  <div class="end" bind:this={root}>
    <div class="column">
      {#if draft}<DraftBanner />{/if}
      <Marigold />
      <h1 tabindex="-1">Lesson complete</h1>
      <!-- Below the title, and not near the day counts. It is in no live region. -->
      {#if practice.welcomeBack}<p class="welcome-back">{WELCOME_BACK}</p>{/if}
      <p class="counts">{summary}</p>
      <Gains lines={gainLines({ newInReview })} {practice} {change} />
      {#if words.length > 0}
        <!-- svelte-ignore a11y_no_redundant_roles (as a list of blocks, the table keeps its roles) -->
        <table class="words" class:long role="table">
          <caption>Words in this lesson</caption>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Word</th>
              <th scope="col" role="columnheader">Romanization</th>
              <th scope="col" role="columnheader">Meaning</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {#each words as word (word.ref)}
              <tr role="row">
                <td role="cell" class="cell-word" lang="te" use:tabStopWhenScrolls>
                  {word.script}
                </td>
                <td role="cell" class="cell-rom" lang="te-Latn">{word.romanization}</td>
                <td role="cell">{word.meaning}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
      <!-- After the summary and the table, so that it does not part them. -->
      {#if install && boxOpen}
        <section class="install-box" aria-labelledby="install-title">
          <h2 id="install-title">Install Other Tongue</h2>
          <InstallSteps where="end" onnotnow={closeBox} onbrowserdone={closeBox} />
        </section>
      {/if}
    </div>
  </div>
  {@render children?.()}
</div>

<!-- The action bar of the lesson layout (lesson.css). -->
<!-- svelte-ignore a11y_no_static_element_interactions (a scroll key from a button of the bar) -->
<div class="abar" onkeydown={(event) => scrollFromBar(event, scroller)}>
  <div class="actions">
    <!-- The key that closed the install box can still be down when the focus comes here. -->
    <button
      type="button"
      class="btn primary"
      bind:this={pathButton}
      onkeydown={ignoreKeyRepeat}
      onclick={onpath}
    >
      Back to the path
    </button>
    <button type="button" class="btn link" onclick={onagain}>Do the lesson again</button>
  </div>
</div>

<style>
  /* No side padding: the width of the end decides the form of the table of words. */
  .panes.end-panes {
    padding: 0 0 var(--c-space-5);
  }

  /* The page width decides the form of the table of words, and the size of its words. */
  .end {
    container-type: inline-size;
    width: 100%;
  }

  .column {
    display: grid;
    gap: var(--c-space-3);
    justify-items: center;
    width: 100%;
    max-width: var(--c-layout-width-task);
    margin-inline: auto;
    /* The side padding is 16 px at most, also with 200% text: a narrow page needs its width. */
    padding: var(--c-space-2) min(var(--c-space-4), 16px) 0;
    text-align: center;
  }

  /* Each part of the column is as wide as the column. The drawing keeps its own largest width. */
  .end .column > :global(*) {
    min-width: 0;
    margin: 0;
  }

  .end .column > :global(.draft-banner),
  .install-box,
  .words {
    justify-self: stretch;
    text-align: left;
  }

  .column h1 {
    font-size: var(--c-type-size-title);
    line-height: var(--c-type-leading-title);
    font-weight: var(--c-type-weight-title);
    letter-spacing: -0.01em;
    overflow-wrap: anywhere;
  }

  /* The first lesson end after 7 or more missed days. */
  .welcome-back {
    font-size: var(--c-type-size-lead);
    font-weight: var(--c-type-weight-emphasis);
    color: var(--s-color-text);
  }

  /* A count of answers. It is not a grade. */
  .counts {
    font-weight: var(--c-type-weight-strong);
  }

  .install-box {
    border: var(--c-shape-line) solid var(--s-color-line-soft);
    border-radius: var(--c-shape-radius-card);
    padding: var(--c-space-2) var(--c-space-3);
  }

  .install-box h2 {
    margin: var(--c-space-1) 0;
    font-size: var(--c-type-size-section);
  }

  .words {
    width: 100%;
    border-collapse: collapse;
  }

  .words caption {
    padding-bottom: var(--c-space-1);
    font-size: var(--c-type-size-section);
    font-weight: var(--c-type-weight-control);
    text-align: left;
  }

  .words th,
  .words td {
    padding: var(--c-space-1) var(--c-space-3) var(--c-space-1) 0;
    border-bottom: var(--c-shape-line-thin) solid var(--s-color-line-soft);
    text-align: left;
    vertical-align: baseline;
    /* Latin text can break inside a long word. */
    overflow-wrap: anywhere;
  }

  /* A column head stays whole: a long meaning does not make "Romanization" break. */
  .words th {
    font-size: var(--c-type-size-meta);
    color: var(--s-color-text-muted);
    overflow-wrap: normal;
  }

  /*
   * A Telugu word never breaks. On a narrow page it gets smaller, down to the smallest size. The
   * class names of the cells are not those of lesson.css (`word`, `rom`), whose rules are for
   * other parts of the player.
   */
  .words .cell-word {
    font-size: max(var(--s-script-size-min), min(var(--c-script-size-list), 12cqi));
    overflow-wrap: normal;
    word-break: normal;
  }

  /* A cell that scrolls is a tab stop (word-table.ts). */
  .words .cell-word:focus-visible {
    outline: var(--c-shape-focus-width) solid var(--s-color-accent);
    outline-offset: var(--c-shape-focus-gap);
  }

  .words .cell-rom {
    font-weight: var(--c-type-weight-strong);
  }

  /* Each button is as wide as the column, so that it is easy to reach on a phone. */
  .actions .btn {
    flex: 1 1 100%;
  }

  /* The second action is quiet and lower, so that the bar takes less of a phone. */
  .abar .actions .btn.link {
    min-height: var(--c-size-target);
    font-size: var(--c-type-size-body);
    font-weight: var(--c-type-weight-emphasis);
  }

  /*
   * A narrow page: the table of words becomes a list of blocks, and it keeps its roles. The column
   * heads stay for a screen reader. A word that is wider than the page scrolls inside its own
   * block (type.md, "The wrap rule", rule 4).
   *
   * The block for `.words.long` below has the same rules for a wider page. A container query
   * cannot read a class, so the rules are there 2 times. Change the 2 blocks together.
   */
  @container (max-width: 22rem) {
    .words,
    .words :is(caption, tbody, tr, td) {
      display: block;
    }

    .words thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .words tr {
      padding: var(--c-space-1) 0;
      border-bottom: var(--c-shape-line-thin) solid var(--s-color-line-soft);
    }

    .words td {
      padding: 0;
      border: 0;
    }

    .words .cell-word {
      overflow-x: auto;
    }
  }

  /*
   * A table with long words becomes a list of blocks sooner (word-table.ts). These are the rules
   * of the block above. Change the 2 blocks together.
   */
  @container (max-width: 30rem) {
    .words.long,
    .words.long :is(caption, tbody, tr, td) {
      display: block;
    }

    .words.long thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .words.long tr {
      padding: var(--c-space-1) 0;
      border-bottom: var(--c-shape-line-thin) solid var(--s-color-line-soft);
    }

    .words.long td {
      padding: 0;
      border: 0;
    }

    .words.long .cell-word {
      overflow-x: auto;
    }
  }
</style>
