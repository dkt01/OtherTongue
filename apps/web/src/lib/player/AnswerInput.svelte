<!--
  The typed answer input with the switch of the on-screen keys (docs/design-standard, chapter 7,
  "Typed answer"). The first answer (AnswerField.svelte) and the retype (RetypeField.svelte) use
  it. It needs no lesson. The keyboard code is in the lesson route chunk, not in the app shell.
-->
<script lang="ts">
  import KeyboardToggle from '../keyboard/KeyboardToggle.svelte';
  import { keyboardTarget } from '../keyboard/keyboardTarget';
  import { blocksSubmit } from './recall';

  let {
    id,
    value,
    lang,
    readOnly,
    keyboard = false,
    describedBy,
    mark,
    ondraft,
    onsubmit,
    input = $bindable(),
  }: {
    id: string;
    value: string;
    lang: 'te' | 'te-Latn';
    readOnly: boolean;
    keyboard?: boolean;
    describedBy: string;
    /** `ok` and `bad` mark a first answer. `off` is the look of a field that takes no more text. */
    mark?: 'ok' | 'bad' | 'off';
    ondraft: (text: string) => void;
    /** The enter key of the on-screen keyboard. */
    onsubmit: () => void;
    input?: HTMLInputElement;
  } = $props();
</script>

<div class="row">
  <input
    bind:this={input}
    {id}
    type="text"
    class={mark}
    {lang}
    {value}
    readonly={readOnly}
    aria-disabled={mark === 'off' ? true : undefined}
    maxlength="200"
    autocomplete="off"
    autocapitalize="off"
    autocorrect="off"
    spellcheck="false"
    enterkeyhint="done"
    aria-describedby={describedBy}
    oninput={(event) => ondraft(event.currentTarget.value)}
    onkeydown={(event) => {
      if (blocksSubmit(event)) event.preventDefault();
    }}
    {@attach readOnly || !keyboard ? null : keyboardTarget({ lang: 'te', onsubmit })}
  />
  {#if keyboard && !readOnly}<KeyboardToggle />{/if}
</div>

<style>
  /* The hint of the key switch goes below the field when the field would get narrow. */
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  input {
    box-sizing: border-box;
    /*
     * The width that the field keeps beside the hint. The second value is the row less the switch
     * (the button of KeyboardToggle.svelte is 44px wide) and the gap, so that the switch never goes to
     * the next line.
     */
    flex: 1 1 min(10rem, 100% - 44px - 0.5rem);
    min-width: 0;
    min-height: 52px;
    padding: 0.375rem 0.875rem;
    font: inherit;
    color: var(--s-color-text);
    background: var(--s-color-card);
    border: 1px solid var(--s-color-line);
    border-radius: var(--c-shape-radius-small);
    /*
     * The focus ring is outside the box. A scroll that brings the field into view leaves room for
     * the ring. So no edge covers it: not the keyboard panel, and not the pinned action bar.
     */
    scroll-margin-block: var(--c-space-2);
  }

  /* `:lang(te)` also matches romanized text, so it is stronger than the `te-Latn` rule of lesson.css. */
  input:lang(te) {
    font-size: 1.25rem;
    line-height: 1.5;
  }

  /* Telugu script. `font: inherit` above also replaces the Telugu font of app.css. */
  input:lang(te):not(:lang(te-Latn)) {
    font-family: var(--s-script-font);
    line-height: 1.8;
  }

  input:focus-visible {
    outline: 3px solid var(--s-color-accent);
    outline-offset: 2px;
  }

  input.ok {
    border: 3px solid var(--c-color-ok);
  }

  input.bad {
    border: 3px dashed var(--c-color-wrong);
  }

  input.off {
    background: var(--s-color-surface);
    color: var(--s-color-text-muted);
    border: var(--c-shape-line-thin) solid var(--s-color-line-soft);
  }

  @media (forced-colors: active) {
    input.off {
      color: GrayText;
      border-color: GrayText;
    }
  }
</style>
