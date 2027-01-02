<!--
  The flower of the day row of the "Today" card: the 3 rings of petals and the center of
  `s-motif-end`, without its 14 small pieces (docs/design-standard/motifs.md, "Slots"). It is
  3.25 rem. It is a decoration, so it has no name. It does not move, and it is the same for each
  count (docs/design-standard/components/learning.md, '"Today" card', rule 7). With forced colors
  it is an outline in `CanvasText`. No native speaker has confirmed the flower: the human decided
  that it ships (motifs.md, "Named exception").

  MarigoldFlower.svelte has the shape of the petals and of the center, and this file gives their
  colors. The lesson-end drawing shows the same flower (../player/Marigold.svelte).
-->
<script lang="ts">
  import MarigoldFlower from './MarigoldFlower.svelte';
</script>

<!-- The point 0,0 is the center of the flower. -->
<svg class="day-flower" viewBox="-64 -64 128 128" aria-hidden="true">
  <MarigoldFlower />
</svg>

<style>
  .day-flower {
    flex: none;
    width: 3.25rem;
    height: 3.25rem;
    pointer-events: none;
  }

  /* The rings, the petals and the center are the parts of MarigoldFlower.svelte. */
  .day-flower :global(:is(.outer, .inner)) {
    fill: var(--s-color-deco);
  }

  .day-flower :global(.second) {
    fill: var(--s-color-deco-2);
  }

  .day-flower :global(.center) {
    fill: var(--s-color-accent);
  }

  .day-flower :global(ellipse) {
    stroke: var(--s-color-deco-line);
    stroke-width: 0.8;
  }

  /* The fills do not show, so the flower is an outline (motifs.md, "Slots", rule 8). */
  @media (forced-colors: active) {
    .day-flower :global(:is(g, .center)) {
      fill: Canvas;
    }

    /*
     * A stroke of 2.5 units is about 1 px at 3.25 rem. The 0.8 units of the normal look are about
     * 0.3 px there.
     */
    .day-flower :global(:is(ellipse, .center)) {
      stroke: CanvasText;
      stroke-width: 2.5;
    }
  }
</style>
