<!--
  One key of the panel (keyboard spec sections 7.1 and 7.4). The name is the English name, then
  the glyph (Label in Name). The panel handles all events: a key only draws itself.
-->
<script lang="ts">
  import type { KeyDef } from '@othertongue/lang-te/keyboard';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  const DOTTED = '◌';
  /** These keys have an icon or a word that is not Telugu. The others show a Telugu glyph. */
  const FUNCTION_ROLES: KeyDef['role'][] = ['space', 'backspace', 'enter', 'hide'];

  interface Props extends HTMLButtonAttributes {
    key: KeyDef;
    name: string;
    unavailable: boolean;
    tabstop: boolean;
  }
  let { key, name, unavailable, tabstop, ...handlers }: Props = $props();

  const isFunction = $derived(FUNCTION_ROLES.includes(key.role));
  const isTelugu = $derived(key.role !== 'joiner' && !isFunction);
  const dotted = $derived(key.glyph.startsWith(DOTTED));
  const mark = $derived(dotted ? key.glyph.slice(DOTTED.length) : key.glyph);
</script>

<button
  type="button"
  class="key {key.role}"
  style:flex-grow={key.width ?? 1}
  data-key-id={key.id}
  aria-disabled={unavailable ? 'true' : undefined}
  tabindex={tabstop ? 0 : -1}
  {...handlers}
>
  {#if isFunction}
    <span class="visually-hidden">{name}</span>
    <span aria-hidden="true" class:glyph={key.role !== 'space'}>{key.glyph}</span>
  {:else}
    <span class="visually-hidden">{name} </span>
    <span lang={isTelugu ? 'te' : undefined} class:glyph={isTelugu}>
      {#if dotted}<span aria-hidden="true">{DOTTED}</span>{/if}{mark}
    </span>
  {/if}
</button>

<style>
  .key {
    flex: 1 1 0;
    min-width: 0;
    height: var(--key-h);
    padding: 0;
    font: inherit;
    color: var(--key-fg);
    background: var(--key-bg);
    border: var(--key-border) solid var(--key-line);
    border-radius: var(--c-shape-radius-key);
    box-shadow: 0 1px 0 var(--key-line);
    touch-action: manipulation;
    user-select: none;
  }
  .sign {
    color: var(--sign-fg);
  }
  .space,
  .backspace,
  .enter,
  .hide,
  .joiner {
    color: var(--fn-fg);
    background: var(--fn-bg);
  }
  .glyph {
    font-family: var(--s-script-font);
    /* The glyph follows the key height, to 1.5rem. ADR-0003 rule 4: 1.8 for Telugu text. */
    font-size: min(1.5rem, calc(var(--key-h) * 0.55));
    line-height: 1.8;
  }
  .joiner,
  .space {
    font-size: 0.875rem;
  }
  .key:not([aria-disabled='true']):is(:active, [data-pressed]) {
    color: var(--on-press);
    background: var(--press);
  }
  .key:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
  /* Not colour alone: a dashed border and no shadow (section 7.4, item 4). */
  .key[aria-disabled='true'] {
    color: var(--off-fg);
    border-style: dashed;
    box-shadow: none;
  }
  .space[aria-disabled='true'],
  .backspace[aria-disabled='true'],
  .enter[aria-disabled='true'],
  .joiner[aria-disabled='true'] {
    color: var(--off-fn-fg);
  }
  @media (forced-colors: active) {
    .key {
      color: ButtonText;
      background: ButtonFace;
      border-color: ButtonBorder;
    }
    /*
     * A pressed key shows a fill of `Highlight` (keyboard spec section 7.4, item 7). With forced
     * colors, a browser paints a plate of `Canvas` behind each text, and the plate hides a label
     * of `HighlightText`. `forced-color-adjust: none` stops the plate. Then the browser changes
     * no color of the key. Thus this rule sets each color, and it removes the shadow. The size of
     * the edge does not change, so the glyph keeps its room.
     */
    .key:not([aria-disabled='true']):is(:active, [data-pressed]) {
      forced-color-adjust: none;
      color: HighlightText;
      background: Highlight;
      border-color: ButtonBorder;
      box-shadow: none;
      outline-color: CanvasText;
    }
    .key[aria-disabled='true'] {
      color: GrayText;
      border-color: GrayText;
    }
  }
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
