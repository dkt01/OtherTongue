<!--
  The small flower of the Telugu skin in the heading of a result "Right": the small form of
  `s-motif-end` (docs/design-standard/motifs.md, "Slots"). It is a decoration: it has no name, and
  the words and the check mark say the result. lesson.css has its size, its color and its motion
  (motion.md, named motion 7), and it hides the flower with forced colors. No native speaker has
  confirmed the flower: the human decided that it ships (motifs.md, "Named exception").
-->
<script lang="ts" module>
  /** One `rotate()` for each of the 8 petals, around the center of the box of 24 by 24. */
  const PETALS = Array.from({ length: 8 }, (_, i) => `rotate(${i * 45} 12 12)`);
</script>

<svg class="fb-flower" viewBox="0 0 24 24" aria-hidden="true">
  {#each PETALS as turn (turn)}<circle cx="18.3" cy="12" r="3.1" transform={turn} />{/each}
  <circle cx="12" cy="12" r="3.4" />
</svg>
