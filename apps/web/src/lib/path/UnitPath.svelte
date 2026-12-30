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
    lang,
    onpick,
  }: {
    tiles: TileView[];
    /** The address that the tile of a lesson opens. */
    hrefOf: (lessonId: string) => string;
    /** The language of the words of the tiles. */
    lang: string;
    /** In place of a plain click on a tile. */
    onpick?: (lessonId: string) => void;
  } = $props();

  let count = $state<1 | 2>(1);
</script>

<!-- Safari does not read a list with `list-style: none` as a list, without the role. -->
<ol class="upath" role="list" data-columns={count} {@attach watchColumns((next) => (count = next))}>
  {#each tiles as tile (tile.id)}
    <li class={['upath-stop', { done: tile.state === 'done' }]}>
      <!-- In 2 columns, this box has the height of the tile. The line to the tile ends in it. -->
      <div class="upath-tile">
        <WordTile {tile} href={hrefOf(tile.id)} {lang} onpick={onpick && (() => onpick(tile.id))} />
      </div>
    </li>
  {/each}
</ol>

<style>
  .upath {
    /* The measures of the line, of this component only: its place in 1 column, its turn in 2. */
    --_offset: 2.25rem;
    --_turn: 1rem;
    /* 2 columns: the space above and below a tile. */
    --_apart: var(--c-space-4);
    /* The gap does not grow with the text, so a tile is not narrower at 200% text. */
    --_gap: min(var(--c-space-4), 16px);
    /* The line after the tile of a list item, and the line from the tile before it. */
    --_line: var(--c-shape-line-strong) dashed var(--s-color-line);
    --_from: var(--c-shape-line-strong) dashed var(--s-color-line);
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

  .upath-tile {
    min-width: 0;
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

  .upath-stop.done + .upath-stop {
    --_from: var(--c-shape-line-strong) solid var(--s-color-accent);
  }

  /* The last tile has no line. */
  .upath-stop:last-child::after {
    display: none;
  }

  /*
   * 2 columns: tile 1 is left, tile 2 is right and starts half a tile lower, tile 3 is left. Each
   * list item has 2 rows, and the next one starts 1 row lower. The empty item in row 1 of column 2
   * moves tile 2 to row 2. The DOM order stays the lesson order. The rows have no smallest height:
   * they take their height from the tiles.
   */
  .upath[data-columns='2'] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 var(--_gap);
  }

  .upath[data-columns='2']::before {
    content: '';
    grid-column: 2;
    grid-row: 1;
  }

  /*
   * The list item has the 2 rows of the list as its own rows (subgrid). So the first part of the
   * line can end at the line between the 2 rows, which is where the next list item starts.
   */
  .upath[data-columns='2'] .upath-stop {
    grid-row: span 2;
    display: grid;
    grid-template-rows: subgrid;
    grid-template-columns: minmax(0, 1fr);
  }

  .upath[data-columns='2'] .upath-stop:nth-child(odd) {
    grid-column: 1;
  }

  .upath[data-columns='2'] .upath-stop:nth-child(even) {
    grid-column: 2;
  }

  /*
   * A tile has the height of its own content, not the height of its 2 rows ("Word tile", rule 6).
   * The box of the tile has that height too, plus the space above and below the tile. Its 2 rows
   * have the same height, so the end of its row 1 is at the middle of the tile.
   */
  .upath[data-columns='2'] .upath-tile {
    grid-area: 1 / 1 / -1 / auto;
    align-self: start;
    display: grid;
    grid-template: 1fr 1fr / minmax(0, 1fr);
  }

  .upath[data-columns='2'] .upath-tile > :global(.ptile) {
    grid-area: 1 / 1 / span 2 / auto;
    margin-block: var(--_apart);
  }

  /*
   * The line from a tile to the next tile has 2 parts. Each tile is on top of the line.
   *
   * Part 1 is in the list item of the tile. It goes down the middle of the column, from behind the
   * tile to the end of row 1 of the list item.
   *
   * Part 2 is in the box of the next tile, which starts there. It goes down, turns, and ends
   * behind the next tile, at the middle of its side. Thus the line always ends at a tile, also
   * when the next tile is short.
   *
   * A tile that ends below the middle of the next tile hides the parts that go down. The line then
   * goes straight from its side to the next tile.
   */
  .upath[data-columns='2'] .upath-stop::before {
    content: '';
    grid-area: 1 / 1;
    margin-block-start: calc(var(--_apart) + var(--_turn));
    pointer-events: none;
  }

  /*
   * The tile after the next tile is below this tile, and it starts 1 row lower than the next
   * tile. It must start below the middle of the next tile, or it would be on top of the turn. So
   * row 1 of a list item must get half of the height of the box of its tile, or more. The grid
   * shares the height of a box between its 2 rows in equal parts only if each of the 2 rows also
   * has an item of 1 row. A row with no such item takes the height before the other row gets a
   * part (CSS Grid Layout, "Distributing Extra Space Across Spanned Tracks"). Thus each list item
   * has part 1 in its row 1 and an empty box in its row 2, the last list item too. The last tile
   * has no line, so its part 1 does not show. e2e/word-path.spec.ts tests this in 3 engines.
   */
  .upath[data-columns='2'] .upath-stop::after {
    position: static;
    display: block;
    grid-area: 2 / 1;
    block-size: 0;
    border: 0;
  }

  .upath[data-columns='2'] .upath-stop:last-child::before {
    visibility: hidden;
  }

  .upath[data-columns='2'] .upath-stop:nth-child(odd)::before {
    margin-inline-start: 50%;
    border-inline-start: var(--_line);
  }

  .upath[data-columns='2'] .upath-stop:nth-child(even)::before {
    margin-inline-end: 50%;
    border-inline-end: var(--_line);
  }

  .upath[data-columns='2'] .upath-stop + .upath-stop .upath-tile::before {
    content: '';
    grid-area: 1 / 1;
    box-sizing: border-box;
    inline-size: calc(100% + var(--_gap));
    border-block-end: var(--_from);
    pointer-events: none;
  }

  /* A tile at the right: the line comes from the middle of the left column. */
  .upath[data-columns='2'] .upath-stop:nth-child(even) .upath-tile::before {
    margin-inline-start: calc(-50% - var(--_gap));
    border-inline-start: var(--_from);
    border-end-start-radius: var(--_turn);
  }

  /* A tile at the left: the line comes from the middle of the right column. */
  .upath[data-columns='2'] .upath-stop:nth-child(odd) .upath-tile::before {
    margin-inline-start: 50%;
    border-inline-end: var(--_from);
    border-end-end-radius: var(--_turn);
  }

  /* The done line is `Highlight`, as the main color is. The browser gives each other line a color. */
  @media (forced-colors: active) {
    .upath-stop.done {
      --_line: var(--c-shape-line-strong) solid Highlight;
    }

    .upath-stop.done + .upath-stop {
      --_from: var(--c-shape-line-strong) solid Highlight;
    }
  }
</style>
