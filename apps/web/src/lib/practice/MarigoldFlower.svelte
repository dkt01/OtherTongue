<!--
  The flower of `s-motif-end`, the marigold of the Telugu skin, seen from above: 3 rings of 16, 12
  and 8 petals around a center (docs/design-standard/motifs.md, "The lesson-end drawing"). It is
  the content of an `<svg>` element: the point 0,0 is the center of the flower, and the flower is
  in a box of 128 by 128 around it. The lesson-end drawing (../player/Marigold.svelte) and the day
  row of the "Today" card (DayFlower.svelte) show it. Each part is one SVG element with a class,
  because the app has no `style` attribute.

  This file has the shape only, and no style. Each caller gives the colors, the size, the motion
  and the look with forced colors in its own style. The code of this file is in a chunk that the
  lesson player and the home page share, and that chunk has no style sheet. A style here would be
  one more file in each load of the 2 pages, and one more name in the initial JS.
-->
<svelte:options namespace="svg" />

<script lang="ts" module>
  /** One `rotate()` for each petal of a ring. `first` is the angle of the first petal. */
  const turns = (count: number, first = 0) =>
    Array.from({ length: count }, (_, i) => `rotate(${first + (i * 360) / count})`);

  const OUTER = turns(16);
  const SECOND = turns(12, 15);
  const INNER = turns(8);
</script>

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
