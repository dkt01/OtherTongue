<!--
  The small flower of the Telugu skin: the small form of `s-motif-end`
  (docs/design-standard/motifs.md, "Slots"). It is a decoration, so it has no name. It has the same
  shape and the same size for each count (docs/design-standard/components/learning.md, "Day chip",
  rule 5). With forced colors its token is `Canvas`, so it does not show. No native speaker has
  confirmed the flower: the human decided that it ships (motifs.md, "Named exception").
-->
<script lang="ts" module>
  /** 8 petals around the center of a 24 x 24 box. */
  const PETALS = Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4;
    return { x: 12 + 6.3 * Math.cos(angle), y: 12 + 6.3 * Math.sin(angle) };
  });
</script>

<script lang="ts">
  /** `large`: `--c-icon-size-large`, for the note. If not, `--c-icon-size-place`, for the chip. */
  let { large = false }: { large?: boolean } = $props();
</script>

<svg class="small-flower" class:large viewBox="0 0 24 24" aria-hidden="true">
  {#each PETALS as { x, y }, i (i)}<circle cx={x} cy={y} r="3.1" />{/each}
  <circle cx="12" cy="12" r="3.4" />
</svg>

<style>
  .small-flower {
    flex: none;
    width: var(--c-icon-size-place);
    height: var(--c-icon-size-place);
    fill: var(--s-color-deco);
    pointer-events: none;
  }

  .large {
    width: var(--c-icon-size-large);
    height: var(--c-icon-size-large);
  }
</style>
