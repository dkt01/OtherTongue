<!--
  The per-field toggle "Telugu keys" (keyboard spec sections 5.1 and 7.6). Put it directly after
  the field, in DOM order. The parent must be a wrapping flex row with a gap. The attachment finds it
  by `data-keyboard-toggle`.
  A pointer press switches the field between the panel and the system keyboard, for this focus.
  A keyboard or screen-reader activation opens the panel and moves focus into it.
-->
<script lang="ts">
  import { keyboardText } from '../i18n/en';
  import { createClickRules } from './click-rules';
  import { KEYBOARD_PANEL_ID, keyboard, type KeyboardController } from './controller.svelte';

  let { controller = keyboard }: { controller?: KeyboardController } = $props();

  const hintId = $props.id();
  const rules = createClickRules();
  /** The field is the element directly before the toggle. */
  let field = $state.raw<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const expanded = $derived(!!field && controller.open && controller.target === field);
  // The platform name only chooses the text of the hint. Section 4.1, item 5.
  const mac = /mac|iphone|ipad/i.test(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
      navigator.platform,
  );

  function find(group: HTMLElement) {
    const before = group.previousElementSibling;
    field =
      before instanceof HTMLInputElement || before instanceof HTMLTextAreaElement ? before : null;
  }

  /** The pointer press keeps the focus where it is. The handler moves it. */
  function press(event: PointerEvent) {
    if (event.button !== 0 || !field) return;
    event.preventDefault();
    rules.pointerDown('toggle');
    controller.switchInput(field);
  }

  function click(event: MouseEvent) {
    // The click that follows a pointer press did its work on `pointerdown`.
    if (!field || !rules.click('toggle', event.detail)) return;
    void controller.focusPanel(field);
  }
</script>

<span class="group" {@attach find}>
  <button
    type="button"
    data-keyboard-toggle
    aria-label={keyboardText.toggle}
    title={keyboardText.toggle}
    aria-controls={KEYBOARD_PANEL_ID}
    aria-expanded={expanded}
    onpointerdown={press}
    onmousedown={(event) => event.preventDefault()}
    onpointerup={() => rules.pointerUp()}
    onpointercancel={() => rules.pointerCancel()}
    onclick={click}
  >
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <rect
        x="2"
        y="6"
        width="20"
        height="12"
        rx="2"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
      />
      <path
        d="M6 10h1M9.5 10h1M13 10h1M16.5 10h1M7 14h10"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
      />
    </svg>
  </button>
  {#if !controller.coarse}
    <span class="hint" id={hintId} data-keyboard-hint>
      {mac ? keyboardText.hintMac : keyboardText.hint}
    </span>
  {/if}
</span>

<style>
  /*
   * The button and the hint are items of the field's row. So the button stays beside the field, and
   * the hint can go to the next line without the button.
   */
  .group {
    display: contents;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 44px;
    height: 44px;
    padding: 0;
    color: inherit;
    background: var(--s-color-surface);
    border: 1px solid var(--s-color-line);
    border-radius: var(--c-shape-radius-chip);
    touch-action: manipulation;
    cursor: pointer;
  }
  button[aria-expanded='true'] {
    background: var(--s-color-accent-soft);
    border-color: var(--s-color-accent);
  }
  button:focus-visible {
    outline: 2px solid var(--s-color-accent);
    outline-offset: 2px;
  }
  .hint {
    font-size: 0.875rem;
    color: var(--s-color-text-muted);
  }
</style>
