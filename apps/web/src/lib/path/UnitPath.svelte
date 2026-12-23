<!--
  The path of one unit: its tiles in lesson order, with a line from each tile to the next
  (docs/design-standard/components/learning.md, "Path"). The line is a decoration: the order of
  the list carries the order of the lessons. columns.ts gives the count of columns, 1 or 2.
-->
<script lang="ts">
  import { watchColumns } from './columns';
  import type { TileView } from './tiles';
  import WordTile from './WordTile.svelte';

  let {
    tiles,
    hrefOf,
    lang = 'te',
    onpick,
  }: {
    tiles: TileView[];
    /** The address that the tile of a lesson opens. */
    hrefOf: (lessonId: string) => string;
    lang?: string;
    /** In place of a plain click on a tile. */
    onpick?: (lessonId: string) => void;
  } = $props();

  let count = $state<1 | 2>(1);
</script>

<ol class="upath" data-columns={count} {@attach watchColumns((next) => (count = next))}>
  {#each tiles as tile (tile.id)}
    <li class={['upath-stop', { done: tile.state === 'done' }]}>
      <WordTile {tile} href={hrefOf(tile.id)} {lang} onpick={onpick && (() => onpick(tile.id))} />
    </li>
  {/each}
</ol>

<style>
  .upath {
    /* The measures of the line, of this component only: its place in 1 column, its turn in 2. */
    --_offset: 2.25rem;
    --_turn: 1rem;
    /* The smallest height of a row of the 2 columns. A tile has 2 rows. */
    --_row: 4.25rem;
    /* The gap does not grow with the text, so a tile is not narrower at 200% text. */
    --_gap: min(var(--c-space-4), 16px);
    --_line: var(--c-shape-line-strong) dashed var(--s-color-line);
    box-sizing: border-box;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--c-space-5);
    margin: 0;
    padding: var(--c-space-1) 0 var(--c-space-4);
    list-style: none;
  }

  .upath-stop {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  /* 1 column: a straight line at the left, from a tile to the next tile. */
  .upath-stop::after {
    content: '';
    position: absolute;
    inset-block-start: 100%;
    inset-inline-start: var(--_offset);
    box-sizing: border-box;
    block-size: var(--c-space-5);
    border-inline-start: var(--_line);
    pointer-events: none;
  }

  /* After a done tile the line is solid, in the main color. */
  .upath-stop.done {
    --_line: var(--c-shape-line-strong) solid var(--s-color-accent);
  }

  .upath-stop:last-child::after {
    display: none;
  }

  /*
   * 2 columns: tile 1 is left, tile 2 is right and starts half a tile lower, tile 3 is left. Each
   * tile has 2 rows, and the next tile starts 1 row lower. The empty item in row 1 of column 2
   * moves tile 2 to row 2. The DOM order stays the lesson order.
   */
  .upath[data-columns='2'] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-rows: minmax(var(--_row), auto);
    gap: 0 var(--_gap);
  }

  .upath[data-columns='2']::before {
    content: '';
    grid-column: 2;
    grid-row: 1;
  }

  .upath[data-columns='2'] .upath-stop {
    grid-row: span 2;
    margin-block-start: var(--c-space-4);
  }

  .upath[data-columns='2'] .upath-stop:nth-child(odd) {
    grid-column: 1;
  }

  .upath[data-columns='2'] .upath-stop:nth-child(even) {
    grid-column: 2;
  }

  /*
   * A tile fills its 2 rows, less the room for the turn of the line, as the mockup draws it. Thus
   * the next tile, which starts 1 row lower, always goes below the end of this tile, and the line
   * ends at its side. The rows take their height from the content, so no text is cut.
   */
  .upath[data-columns='2'] .upath-stop > :global(.ptile) {
    flex: 1 1 auto;
  }

  /*
   * The line goes down from the middle of the tile, turns, and goes to the middle of the next
   * column. The next tile is on top of the last part of the line.
   */
  .upath[data-columns='2'] .upath-stop::after {
    position: static;
    flex: none;
    align-self: flex-start;
    inline-size: calc(100% + var(--_gap));
    block-size: var(--c-space-4);
    border-block-end: var(--_line);
  }

  .upath[data-columns='2'] .upath-stop:nth-child(odd)::after {
    margin-inline-start: 50%;
    border-end-start-radius: var(--_turn);
  }

  .upath[data-columns='2'] .upath-stop:nth-child(even)::after {
    margin-inline-start: calc(-50% - var(--_gap));
    border-inline-start: 0;
    border-inline-end: var(--_line);
    border-end-end-radius: var(--_turn);
  }

  /* The done line is `Highlight`, as the main color is. The browser gives each other line a color. */
  @media (forced-colors: active) {
    .upath-stop.done {
      --_line: var(--c-shape-line-strong) solid Highlight;
    }
  }
</style>
