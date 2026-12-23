<!--
  Lesson end (docs/design-standard, template "End"): the draft banner, the drawing of the skin,
  the title, the counts of this run, the list of gains, the table of words and the 2 buttons. v1
  has no pass mark. The buttons are there from the start: no motion holds them back.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { getEventLog, onEventAppended } from '../events/log';
  import InstallSteps from '../pwa/InstallSteps.svelte';
  import DraftBanner from './DraftBanner.svelte';
  import Gains from './Gains.svelte';
  import { gainLines, watchNewInReview } from './gains';
  import type { ItemView } from './items';
  import Marigold from './Marigold.svelte';
  import { hasLongWords } from './word-table';

  let {
    draft,
    summary,
    words,
    install = false,
    onpath,
    onagain,
  }: {
    draft: boolean;
    summary: string;
    words: ItemView[];
    /** The install box shows. The player decided before this screen rendered. */
    install?: boolean;
    onpath: () => void;
    onagain: () => void;
  } = $props();

  let boxOpen = $state(true);
  let heading: HTMLElement;
  /** The box goes away: the page heading takes the focus. */
  function closeBox() {
    boxOpen = false;
    heading.focus();
  }

  /** The items that this run put into review. The event log gives the count after the first paint. */
  let newInReview = $state(0);
  onMount(() =>
    watchNewInReview(
      () => ({ events: () => getEventLog().events(), onAppended: onEventAppended }),
      Date.now(),
      (count) => (newInReview = count),
    ),
  );

  const long = $derived(hasLongWords(words.map((word) => word.script)));
</script>

<div class="end">
  <div class="column">
    {#if draft}<DraftBanner />{/if}
    <Marigold />
    <h1 tabindex="-1" bind:this={heading}>Lesson complete</h1>
    <p class="counts">{summary}</p>
    <Gains lines={gainLines({ newInReview })} />
    {#if install && boxOpen}
      <section class="install-box" aria-labelledby="install-title">
        <h2 id="install-title">Install Other Tongue</h2>
        <InstallSteps where="end" onnotnow={closeBox} onbrowserdone={closeBox} />
      </section>
    {/if}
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
              <td role="cell" class="word" lang="te">{word.script}</td>
              <td role="cell" class="rom" lang="te-Latn">{word.romanization}</td>
              <td role="cell">{word.meaning}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <div class="actions">
      <button type="button" class="btn primary" onclick={onpath}>Back to the path</button>
      <button type="button" class="btn link" onclick={onagain}>Do the lesson again</button>
    </div>
  </div>
</div>

<style>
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
    padding: var(--c-space-2) var(--c-space-4) var(--c-space-5);
    text-align: center;
  }

  /* Each part of the column is as wide as the column. The drawing keeps its own largest width. */
  .end .column > :global(*) {
    min-width: 0;
    margin: 0;
  }

  .end .column > :global(.draft-banner),
  .install-box,
  .words,
  .actions {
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
    /* Not collapsed: a collapsed rule can be 1 px lower below a Telugu cell than below the others. */
    border-collapse: separate;
    border-spacing: 0;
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

  .words th {
    font-size: var(--c-type-size-meta);
    color: var(--s-color-text-muted);
  }

  /* A Telugu word never breaks. On a narrow page it gets smaller, down to the smallest size. */
  .words .word {
    font-size: max(var(--s-script-size-min), min(var(--c-script-size-list), 12cqi));
    overflow-wrap: normal;
    word-break: normal;
  }

  .words .rom {
    font-weight: var(--c-type-weight-strong);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-2);
  }

  /* Each button is as wide as the column, so that it is easy to reach on a phone. */
  .actions .btn {
    flex: 1 1 100%;
  }

  .actions .primary {
    min-height: var(--c-size-control);
  }

  /*
   * A narrow page: the table of words becomes a list of blocks, and it keeps its roles. The column
   * heads stay for a screen reader. A word that is wider than the page scrolls inside its own
   * block (type.md, "The wrap rule", rule 4).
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

    .words .word {
      overflow-x: auto;
    }
  }

  /* A table with long words becomes a list of blocks sooner (word-table.ts). */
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

    .words.long .word {
      overflow-x: auto;
    }
  }
</style>
