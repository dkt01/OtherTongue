<!--
  The flower of the day row of the "Today" card: the 3 rings of petals and the center of
  `s-motif-end`, without its 14 small pieces (docs/design-standard/motifs.md, "Slots"). It is
  3.25 rem. It is a decoration, so it has no name. It does not move, and it is the same for each
  count (docs/design-standard/components/learning.md, '"Today" card', rule 7). With forced colors
  it is an outline in `CanvasText`. No native speaker has confirmed the flower: the human decided
  that it ships (motifs.md, "Named exception").

  The petals have the measures of the lesson-end drawing (../player/Marigold.svelte). That file is
  in the chunk of the lesson player, and its flower opens with a motion. So this file draws the
  flower again, with no motion.
-->
<script lang="ts" module>
  /** One `rotate()` for each petal of a ring. `first` is the angle of the first petal. */
  const turns = (count: number, first = 0) =>
    Array.from({ length: count }, (_, i) => `rotate(${first + (i * 360) / count})`);

  const OUTER = turns(16);
  const SECOND = turns(12, 15);
  const INNER = turns(8);
</script>

<!-- The point 0,0 is the center of the flower. -->
<svg class="day-flower" viewBox="-64 -64 128 128" aria-hidden="true">
  <g class="outer">
    {#each OUTER as turn (turn)}<ellipse cy="-44" rx="9" ry="16" transform={turn} />{/each}
  </g>
  <g class="second">
    {#each SECOND as turn (turn)}<ellipse cy="-29" rx="8" ry="14" transform={turn} />{/each}
  </g>
  <g class="inner">
    {#each INNER as turn (turn)}<ellipse cy="-15" rx="7" ry="11" transform={turn} />{/each}
  </g>
  <circle class="center" r="8" />
</svg>

<style>
  .day-flower {
    flex: none;
    width: 3.25rem;
    height: 3.25rem;
    pointer-events: none;
  }

  .outer,
  .inner {
    fill: var(--s-color-deco);
  }

  .second {
    fill: var(--s-color-deco-2);
  }

  .center {
    fill: var(--s-color-accent);
  }

  ellipse {
    stroke: var(--s-color-deco-line);
    stroke-width: 0.8;
  }

  /* The fills do not show, so the flower is an outline (motifs.md, "Slots", rule 8). */
  @media (forced-colors: active) {
    .outer,
    .second,
    .inner,
    .center {
      fill: Canvas;
    }

    /*
     * A stroke of 2.5 units is about 1 px at 3.25 rem. The 0.8 units of the normal look are about
     * 0.3 px there.
     */
    ellipse,
    .center {
      stroke: CanvasText;
      stroke-width: 2.5;
    }
  }
</style>
