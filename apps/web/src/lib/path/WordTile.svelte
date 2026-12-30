<!--
  One lesson on the path: a link with the first new word of the lesson, its helper lines, the
  lesson title and the state in words (docs/design-standard/components/learning.md, "Word tile").
  The name of the link is its text, in this order. No tile is locked. On a wide screen, the tile of
  the lesson that shows beside the path is the current item: `aria-current` and a fill.
-->
<script lang="ts">
  import PathIcon from './PathIcon.svelte';
  import { plainClick } from './plain-click';
  import type { TileView } from './tiles';
  import { fitTileWord } from './word-fit';

  let {
    tile,
    href,
    lang,
    onpick,
  }: {
    tile: TileView;
    href: string;
    /** The language of the word. The romanization has the same language with `-Latn`. */
    lang: string;
    /** In place of a plain click on the link. */
    onpick?: () => void;
  } = $props();

  const word = $derived(tile.word);
</script>

<a
  class={['ptile', tile.state]}
  data-focus="row-{tile.id}"
  aria-current={tile.current ? 'true' : undefined}
  {href}
  onclick={onpick && plainClick(onpick)}
>
  {#if word}
    <span class="ptile-word">
      <span class="ptile-script" {lang} {@attach fitTileWord(word.clusters)}>{word.script}</span>
    </span>
    {#if word.romanization || word.meaning}
      <span class="ptile-help">
        {#if word.romanization}
          <span class="ptile-rom" lang="{lang}-Latn">{word.romanization}</span>
        {/if}
        {#if word.meaning}
          <span class="ptile-meaning">{word.romanization ? '· ' : ''}{word.meaning}</span>
        {/if}
      </span>
    {/if}
  {/if}
  <span class="ptile-title">{tile.title}</span>
  <span class="ptile-facts">
    <span class="ptile-fact">
      <PathIcon name={tile.strand === 'script' ? 'pen' : 'speech'} />
      {tile.strandWord}
    </span>
    {#if tile.state === 'next'}
      <span class="ptile-tag next">{tile.stateWord}</span>
    {:else}
      <span>{tile.stateWord}</span>
    {/if}
    {#if tile.draft}
      <span class="ptile-tag draft"><PathIcon name="alert" /> Draft</span>
    {/if}
  </span>
  {#if tile.state === 'done'}
    <!-- A decoration: the word "Done" carries the state. -->
    <span class="ptile-mark" aria-hidden="true"><PathIcon name="check" heavy /></span>
  {/if}
</a>

<style>
  .ptile {
    --_edge: var(--c-shape-line);
    /* The ring of the "next" tile and the pressed size are measures of this component only. */
    --_ring: 5px;
    --_pressed: 0.97;
    /* The side padding does not grow with the text, so the word has the same room at 200% text. */
    --_side: min(var(--c-space-3), 12px);
    position: relative;
    z-index: 1;
    /* The word reads the width of the tile, less its paddings and its edges, as 100cqi. */
    container-type: inline-size;
    box-sizing: border-box;
    display: grid;
    gap: var(--c-space-1);
    align-content: start;
    min-width: 0;
    margin: 0;
    padding: var(--c-space-2) var(--_side) var(--c-space-3);
    border: var(--_edge) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-card);
    background: var(--s-color-card);
    color: var(--s-color-text);
    font-family: var(--c-type-font);
    font-size: var(--c-type-size-body);
    font-weight: var(--c-type-weight-body);
    line-height: var(--c-type-leading-body);
    text-align: start;
    text-decoration: none;
    transition: transform var(--c-motion-press) var(--c-ease-enter);
  }

  .ptile.done {
    background: var(--s-color-accent-soft);
    border-color: var(--s-color-accent);
  }

  .ptile.next {
    --_edge: var(--c-shape-line-strong);
    border-color: var(--s-color-accent);
    box-shadow: 0 0 0 var(--_ring) var(--s-color-accent-soft);
  }

  /*
   * The lesson of the tile shows beside the path: the current item, with the fill of the state
   * "Current" (docs/design-standard/components/README.md, "States of a control"). Each text of
   * the tile has the text color of that fill. A tag keeps its own fill and its own text. The next
   * lesson has its card, so the "next" tile is never the current tile.
   */
  .ptile[aria-current] {
    background: var(--s-color-accent);
    border-color: var(--s-color-accent);
    color: var(--s-color-on-accent);
  }

  .ptile[aria-current] .ptile-meaning,
  .ptile[aria-current] .ptile-facts {
    color: inherit;
  }

  @media (hover: hover) {
    .ptile:hover {
      border-color: var(--s-color-text);
    }
  }

  .ptile:focus-visible {
    outline: var(--c-shape-focus-width) solid var(--c-color-focus);
    outline-offset: var(--c-shape-focus-gap);
  }

  .ptile:active {
    transform: scale(var(--_pressed));
  }

  .ptile-word,
  .ptile-help,
  .ptile-title {
    display: block;
    min-width: 0;
  }

  /*
   * The fit rule: the width of the box, divided by the count of clusters and by the mean width
   * of a cluster. Not more than the top size, and not less than the smallest size. word-fit.ts
   * gives --_clusters. It gives --_cap only for a word that is still wider than the box: a tile is
   * a link, so the word does not scroll, and it gets smaller.
   */
  .ptile .ptile-script {
    --_fit: clamp(
      var(--s-script-size-min),
      calc(100cqi / (var(--_clusters, 1) * var(--s-script-cluster))),
      calc(var(--c-script-size-list) * var(--s-script-scale))
    );
    display: block;
    font-size: min(var(--_cap, var(--_fit)), var(--_fit));
    font-weight: var(--c-type-weight-emphasis);
    line-height: var(--s-script-leading);
    /* A line breaks only between words. A word is never split. */
    overflow-wrap: normal;
    word-break: normal;
  }

  .ptile-help {
    font-size: var(--c-type-size-small);
    font-weight: var(--c-type-weight-meta);
    line-height: var(--c-type-leading-dense);
    overflow-wrap: anywhere;
  }

  /* `:lang(te)` in app.css also matches romanized text. Only script text is larger. */
  .ptile .ptile-rom {
    font-family: var(--c-type-font);
    font-size: inherit;
    line-height: inherit;
  }

  .ptile-meaning {
    color: var(--s-color-text-muted);
  }

  .ptile-title {
    font-weight: var(--c-type-weight-control);
    line-height: var(--c-type-leading-heading);
    overflow-wrap: anywhere;
  }

  .ptile-facts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--c-space-1) var(--c-space-2);
    font-size: var(--c-type-size-meta);
    font-weight: var(--c-type-weight-meta);
    color: var(--s-color-text-muted);
  }

  .ptile-fact,
  .ptile-tag {
    display: inline-flex;
    align-items: center;
    gap: var(--c-space-1);
  }

  .ptile-tag {
    padding: 0 var(--c-space-2);
    border: var(--c-shape-line-thin) solid currentColor;
    border-radius: var(--c-shape-radius-chip);
    font-size: var(--c-type-size-label);
    font-weight: var(--c-type-weight-strong);
    white-space: nowrap;
  }

  .ptile-tag.next {
    background: var(--s-color-accent-soft);
    color: var(--s-color-accent-text);
  }

  /* Draft has a dashed edge and the alert icon, as the draft banner has. */
  .ptile-tag.draft {
    border-style: dashed;
    background: var(--c-color-draft-fill);
    color: var(--c-color-draft);
  }

  .ptile-mark {
    position: absolute;
    inset-block-start: calc(-1 * var(--c-space-3));
    inset-inline-end: calc(-1 * var(--c-space-2));
    box-sizing: border-box;
    display: grid;
    place-items: center;
    width: var(--c-size-mark);
    height: var(--c-size-mark);
    border: var(--c-shape-line) solid var(--s-color-bg);
    /* A circle. */
    border-radius: 50%;
    background: var(--s-color-accent);
    color: var(--s-color-on-accent);
    font-size: var(--c-type-size-small);
    pointer-events: none;
  }

  /* Nothing changes size. The pressed tile has the hover look. */
  @media (prefers-reduced-motion: reduce) {
    .ptile {
      transition: none;
    }

    .ptile:active {
      transform: none;
      border-color: var(--s-color-text);
    }
  }

  @media (forced-colors: active) {
    .ptile.next {
      border-color: Highlight;
    }

    /* A browser paints a plate behind each text, and the text of a fill is not readable on it.
       So the current tile has no fill. It has a wide edge at its start, as the current result of
       the Dictionary has. */
    .ptile[aria-current] {
      background: Canvas;
      border-color: CanvasText;
      border-inline-start: 6px solid Highlight;
      color: CanvasText;
    }

    .ptile-mark {
      border-color: CanvasText;
      background: Canvas;
      color: CanvasText;
    }
  }
</style>
