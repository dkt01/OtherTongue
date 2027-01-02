<!--
  The lesson-end drawing of the Telugu skin (`s-motif-end`): a marigold, seen from above, with 14
  small pieces around it (docs/design-standard/motifs.md, "The lesson-end drawing"). It is a
  decoration: it has no name and takes no pointer input. It opens one time (motion.md, named
  motion 10). With reduced motion, it shows open at once. Each part is one SVG element with a
  class, because the app has no `style` attribute. ../practice/MarigoldFlower.svelte has the shape
  of the flower: its 3 rings of petals and its center. This file gives their colors.
-->
<script lang="ts" module>
  /** A small piece: x, y, the number of its color, and its shape. */
  type Piece = [x: number, y: number, color: 1 | 2 | 3, shape: 'square' | 'dot'];

  /** In the order in which they move out. A square is on its corner. */
  const PIECES: Piece[] = [
    [-128, -52, 1, 'square'],
    [-104, 18, 2, 'dot'],
    [-146, 40, 3, 'square'],
    [-88, -70, 2, 'dot'],
    [-120, 70, 1, 'dot'],
    [128, -48, 2, 'square'],
    [102, 26, 1, 'dot'],
    [148, 30, 3, 'dot'],
    [90, -72, 3, 'square'],
    [118, 72, 2, 'square'],
    [-60, -82, 3, 'dot'],
    [58, 84, 1, 'square'],
    [-52, 86, 2, 'square'],
    [64, -84, 1, 'dot'],
  ];
</script>

<script lang="ts">
  import MarigoldFlower from '../practice/MarigoldFlower.svelte';
</script>

<!-- The point 0,0 is the center of the flower, so each part grows and turns around it. -->
<svg class="marigold" viewBox="-164 -96 328 192" aria-hidden="true">
  {#each PIECES as [x, y, color, shape], i (i)}
    {#if shape === 'square'}
      <path class="piece c{color}" d="M{x} {y - 8}l8 8-8 8-8-8z" />
    {:else}
      <circle class="piece c{color}" cx={x} cy={y} r="5.5" />
    {/if}
  {/each}
  <MarigoldFlower />
</svg>

<style>
  .marigold {
    display: block;
    width: 100%;
    max-width: var(--c-layout-width-columns);
    height: auto;
    pointer-events: none;
  }

  /* The rings, the petals and the center are the parts of MarigoldFlower.svelte. */
  .marigold :global(:is(.outer, .inner)) {
    fill: var(--s-color-deco);
  }

  .marigold :global(.second),
  .c3 {
    fill: var(--s-color-deco-2);
  }

  .marigold :global(.center),
  .c1 {
    fill: var(--s-color-accent);
  }

  .c2 {
    fill: var(--s-color-second);
  }

  .marigold :global(ellipse) {
    stroke: var(--s-color-deco-line);
    stroke-width: 0.8;
  }

  /* Only `opacity` and `transform` change. Each part ends in its own state. */
  @keyframes open {
    from {
      opacity: 0;
      transform: var(--_from);
    }
  }

  /*
   * The center, then the rings from the inner one to the outer one, then the pieces. A piece grows
   * around the center of the flower, so it moves out to its place. A ring is a `g` element of
   * MarigoldFlower.svelte.
   */
  @media (prefers-reduced-motion: no-preference) {
    .marigold :global(.center) {
      --_from: scale(0);
      animation: open var(--c-motion-pop) var(--c-ease-pop) both;
    }
    .marigold :global(g) {
      animation: open var(--c-motion-end) var(--c-ease-pop) both;
    }
    .marigold :global(.inner) {
      --_from: scale(0) rotate(-60deg);
      animation-delay: var(--c-motion-end-gap);
    }
    .marigold :global(.second) {
      --_from: scale(0.2) rotate(-40deg);
      animation-delay: calc(var(--c-motion-end-gap) * 4);
    }
    .marigold :global(.outer) {
      --_from: scale(0.3) rotate(-30deg);
      animation-delay: calc(var(--c-motion-end-gap) * 7);
    }
    .piece {
      --_from: scale(0.2);
      animation: open var(--c-motion-end) var(--c-ease-enter) both;
      animation-delay: calc(var(--c-motion-end-gap) * var(--_step));
    }
    /* Piece 1 starts 9 gaps after the center, and each next piece 1 gap later. */
    .piece:nth-child(1) {
      --_step: 9;
    }
    .piece:nth-child(2) {
      --_step: 10;
    }
    .piece:nth-child(3) {
      --_step: 11;
    }
    .piece:nth-child(4) {
      --_step: 12;
    }
    .piece:nth-child(5) {
      --_step: 13;
    }
    .piece:nth-child(6) {
      --_step: 14;
    }
    .piece:nth-child(7) {
      --_step: 15;
    }
    .piece:nth-child(8) {
      --_step: 16;
    }
    .piece:nth-child(9) {
      --_step: 17;
    }
    .piece:nth-child(10) {
      --_step: 18;
    }
    .piece:nth-child(11) {
      --_step: 19;
    }
    .piece:nth-child(12) {
      --_step: 20;
    }
    .piece:nth-child(13) {
      --_step: 21;
    }
    .piece:nth-child(14) {
      --_step: 22;
    }
  }

  /* The fills do not show, so the drawing is an outline (motifs.md, "Slots", rule 8). */
  @media (forced-colors: active) {
    .marigold :global(:is(g, .center)),
    .piece {
      fill: Canvas;
    }
    .marigold :global(:is(ellipse, .center)),
    .piece {
      stroke: CanvasText;
      stroke-width: 0.8;
    }
  }
</style>
