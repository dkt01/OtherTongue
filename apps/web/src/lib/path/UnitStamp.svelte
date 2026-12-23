<!--
  The stamp of a unit: the learner completed each lesson of the unit one time or more
  (docs/design-standard/components/learning.md, "Unit stamp"). It is not a control. A lesson reset
  does not remove it: tiles.ts decides when a unit has it.
-->
<script lang="ts">
  import PathIcon from './PathIcon.svelte';

  let {
    small = false,
  }: {
    /** The stamp of a closed unit is smaller. */
    small?: boolean;
  } = $props();
</script>

<span class={['ustamp', { small }]}>
  <PathIcon name="check" />
  <span class="ustamp-text">Unit complete</span>
</span>

<style>
  .ustamp {
    /* The measures of this component only: the turn to the left, and the size in a closed unit. */
    --_turn: -10deg;
    --_size: var(--c-size-target);
    --_icon-size: var(--c-icon-size-large);
    position: relative;
    box-sizing: border-box;
    display: inline-grid;
    place-items: center;
    flex: none;
    width: var(--_size);
    height: var(--_size);
    border: var(--c-shape-line) dashed var(--s-color-text);
    /* A circle. */
    border-radius: 50%;
    color: var(--s-color-text);
    transform: rotate(var(--_turn));
  }

  .ustamp.small {
    --_size: 2.25rem;
  }

  /* Only for a screen reader. The words are a part of the name of the unit header. */
  .ustamp-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
