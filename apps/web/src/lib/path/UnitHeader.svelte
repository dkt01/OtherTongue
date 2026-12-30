<!--
  The header of one unit: a button in a heading that opens and closes the path of the unit
  (docs/design-standard/components/learning.md, "Unit header"). The name of the button is its
  text: the unit, its title, the count line ("n of m done", or "m lessons" for a new learner) and
  the words of the stamp.
-->
<script lang="ts">
  import PathIcon from './PathIcon.svelte';
  import type { UnitView } from './tiles';
  import UnitStamp from './UnitStamp.svelte';

  let {
    unit,
    open,
    plain = false,
    ontoggle,
  }: {
    unit: UnitView;
    /** The path of the unit shows. */
    open: boolean;
    /**
     * For a new learner: the line says "4 lessons" and the header has no bar, so that the page
     * shows no zero and no empty box (docs/design-standard/patterns/README.md, "The first run").
     */
    plain?: boolean;
    ontoggle: () => void;
  } = $props();

  const share = $derived(unit.total > 0 ? unit.done / unit.total : 0);
</script>

<h2 class="uhead-h">
  <button
    type="button"
    class={['uhead', unit.fill]}
    data-focus="unit-{unit.id}"
    aria-expanded={open}
    onclick={ontoggle}
  >
    <span class="uhead-text">
      <span class="uhead-kicker">Unit {unit.number}</span>
      <span class="uhead-title">{unit.title}</span>
      <span class="uhead-count">
        {#if plain}
          {unit.total} {unit.total === 1 ? 'lesson' : 'lessons'}
        {:else}
          {unit.done} of {unit.total} done
        {/if}
      </span>
      {#if open && !plain}
        <!-- A decoration: the line "n of m done" has the same count in words. -->
        <span class="uhead-bar" aria-hidden="true">
          <span
            class="uhead-fill"
            {@attach (fill: HTMLElement) => fill.style.setProperty('--_done', String(share))}
          ></span>
        </span>
      {/if}
    </span>
    <span class="uhead-end">
      {#if unit.stamped}<UnitStamp small={!open} />{/if}
      <PathIcon name={open ? 'up' : 'down'} />
    </span>
  </button>
</h2>

<style>
  .uhead-h {
    margin: 0;
    padding: 0;
    border: 0;
    font: inherit;
  }

  .uhead {
    /* The smallest height of a closed unit: a measure of this component only. */
    --_closed: 3.25rem;
    --_fill: var(--s-color-accent-soft);
    box-sizing: border-box;
    display: flex;
    /* With large text in a narrow box, the stamp and the chevron go below the text. */
    flex-wrap: wrap;
    align-items: center;
    gap: var(--c-space-2) var(--c-space-3);
    width: 100%;
    min-height: var(--c-size-choice);
    margin: 0;
    padding: var(--c-space-2) var(--c-space-4);
    /* No edge. With forced colors, the edge shows. */
    border: var(--c-shape-line-thin) solid transparent;
    border-radius: var(--c-shape-radius-card);
    background: var(--_fill);
    color: var(--s-color-text);
    font-family: var(--c-type-font);
    font-size: var(--c-type-size-lead);
    font-weight: var(--c-type-weight-control);
    line-height: var(--c-type-leading-heading);
    text-align: start;
    cursor: pointer;
    transition: transform var(--c-motion-press) var(--c-ease-enter);
  }

  /* The fill only helps the eye to find a unit. It is not a state. */
  .uhead.second {
    --_fill: var(--s-color-second-soft);
  }

  .uhead.deco {
    --_fill: var(--s-color-deco-soft);
  }

  .uhead[aria-expanded='false'] {
    min-height: var(--_closed);
  }

  @media (hover: hover) {
    .uhead:hover {
      border-color: var(--s-color-text);
    }
  }

  .uhead:focus-visible {
    outline: var(--c-shape-focus-width) solid var(--c-color-focus);
    outline-offset: var(--c-shape-focus-gap);
  }

  .uhead:active {
    transform: scale(var(--c-motion-press-scale));
  }

  /* The text is as wide as its longest word or more, so a word of the title stays whole. */
  .uhead-text {
    flex: 1 1 0;
    display: grid;
    gap: var(--c-space-1);
    min-width: min-content;
    max-width: 100%;
  }

  .uhead-end {
    display: inline-flex;
    align-items: center;
    gap: var(--c-space-3);
    margin-inline-start: auto;
  }

  /* A closed unit has its 3 lines in one row that wraps. */
  .uhead[aria-expanded='false'] .uhead-text {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--c-space-2);
  }

  .uhead-kicker {
    font-size: var(--c-type-size-label);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--s-color-text-muted);
  }

  .uhead-title {
    overflow-wrap: break-word;
  }

  .uhead-count {
    font-size: var(--c-type-size-meta);
    font-weight: var(--c-type-weight-strong);
    color: var(--s-color-text-muted);
  }

  .uhead-bar {
    box-sizing: border-box;
    display: block;
    height: var(--c-size-bar-thin);
    overflow: hidden;
    border-radius: var(--c-shape-radius-chip);
    background: var(--s-color-track);
  }

  /* The fill moves with a transform. The width of the bar does not change. */
  .uhead-fill {
    display: block;
    height: 100%;
    border-radius: var(--c-shape-radius-chip);
    background: var(--s-color-accent);
    transform: translateX(calc((var(--_done, 0) - 1) * 100%));
    transition: transform var(--c-motion-grow) var(--c-ease-enter);
  }

  .uhead-fill:dir(rtl) {
    transform: translateX(calc((1 - var(--_done, 0)) * 100%));
  }

  /* Nothing moves and nothing changes size. The pressed header has the hover look. */
  @media (prefers-reduced-motion: reduce) {
    .uhead,
    .uhead-fill {
      transition: none;
    }

    .uhead:active {
      transform: none;
      border-color: var(--s-color-text);
    }
  }

  @media (forced-colors: active) {
    .uhead {
      border-color: CanvasText;
    }

    .uhead-bar {
      border: var(--c-shape-line-thin) solid CanvasText;
      background: Canvas;
    }

    /* A fill that shows progress is `Highlight`. */
    .uhead-fill {
      forced-color-adjust: none;
      background: Highlight;
    }
  }
</style>
