<!--
  The icons of the path: line drawings on a grid of 24 units, from the redesign mockups
  (design/OtherTongue-cdta.1). Each one is a decoration. The words beside it say the same.
-->
<script lang="ts">
  const PATHS = {
    check: 'M5 12.5l4.5 4.5L19 7.5',
    alert: 'M12 4l9 16H3zM12 10v4.5M12 17.4v.2',
    up: 'M5 15l7-7 7 7',
    down: 'M5 9l7 7 7-7',
    speech: 'M4 5h16v11H11l-5 4v-4H4z',
    pen: 'M4 20l4.2-1L20 7.2 16.8 4 5 15.8zM14.5 6.5l3 3',
  };

  let {
    name,
    heavy = false,
  }: {
    name: keyof typeof PATHS;
    /** A line of 3 units, as the check of the "done" mark of a tile has. */
    heavy?: boolean;
  } = $props();
</script>

<svg class={['picon', { heavy }]} viewBox="0 0 24 24" aria-hidden="true">
  <path d={PATHS[name]} />
</svg>

<style>
  .picon {
    /* A drawing has the size of the text beside it, or the size that its box gives. */
    width: var(--_icon-size, var(--c-icon-size-text));
    height: var(--_icon-size, var(--c-icon-size-text));
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: var(--c-icon-line);
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .picon.heavy {
    stroke-width: 3;
  }
</style>
