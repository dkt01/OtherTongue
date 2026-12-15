<!--
  The keyboard panel (keyboard spec sections 4.2, 5.3, 7.1 to 7.5): header (page buttons, message
  line, hide button), sign row slot, the keys of the current page and the bottom row. The panel
  draws the layout once. Context changes only the sign row and the unavailable states.
  The arrow-key grid is bead 6l7.11 (KB-7).
-->
<script lang="ts">
  import type { KeyDef } from '@othertongue/lang-te/keyboard';
  import { tick } from 'svelte';
  import { keyboardText } from '../i18n/en';
  import { createClickRules } from './click-rules';
  import type { KeyboardController } from './controller.svelte';
  import Key from './Key.svelte';

  let { controller }: { controller: KeyboardController } = $props();

  /** Hold-to-repeat on backspace: the first wait and the time between steps. */
  const REPEAT_DELAY_MS = 450;
  const REPEAT_STEP_MS = 80;
  /** The sign row has one row from this panel width (section 7.5). */
  const WIDE_PANEL_PX = 480;
  /** Below this viewport height the keys are shorter (section 7.5). */
  const SHORT_VIEWPORT_PX = 500;

  const rules = createClickRules();
  const language = $derived(controller.loaded?.language);
  const layout = $derived(language?.layout);
  const page = $derived(
    layout?.pages.find((candidate) => candidate.id === controller.page) ?? layout?.pages[0],
  );
  const optional = $derived(layout?.optionalRows[0]);
  const showSigns = $derived(!!optional && optional.context.includes(controller.context));
  const firstKey = $derived(page?.rows[0]?.[0]);

  let root = $state.raw<HTMLElement>();
  let signGroup = $state.raw<HTMLElement>();
  let width = $state(Math.min(window.innerWidth, 720));
  let viewportHeight = $state(window.visualViewport?.height ?? window.innerHeight);
  let stopId = $state('');

  const wide = $derived(width >= WIDE_PANEL_PX);
  const short = $derived(viewportHeight < SHORT_VIEWPORT_PX);
  const signRows = $derived(wide ? 1 : 2);
  const rowCount = $derived((page?.rows.length ?? 0) + 1 + signRows);

  /** The ids of the keys on screen. The tab stop is one of them. */
  const visible = $derived([
    ...(page?.rows.flat() ?? []),
    ...(layout?.bottomRow ?? []),
    ...(showSigns ? (optional?.keys ?? []) : []),
  ]);
  const tabStop = $derived(
    visible.some((key) => key.id === stopId) ? stopId : (firstKey?.id ?? ''),
  );

  $effect(() => {
    const viewport = window.visualViewport;
    const update = () => (viewportHeight = viewport?.height ?? window.innerHeight);
    viewport?.addEventListener('resize', update);
    window.addEventListener('resize', update);
    return () => {
      viewport?.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
    };
  });

  // The sign row hides while a sign key has focus (section 7.2, item 11). This runs before the
  // update of the DOM, so the browser never removes the focused element.
  $effect.pre(() => {
    if (showSigns || !signGroup?.contains(document.activeElement)) return;
    controller.panelUpdating = true;
    const next = firstKey && root?.querySelector<HTMLElement>(`[data-key-id="${firstKey.id}"]`);
    next?.focus();
    controller.announceSignsHidden();
    void tick().then(() => (controller.panelUpdating = false));
  });

  let repeatTimer: ReturnType<typeof setTimeout> | undefined;

  function startRepeat(key: KeyDef): void {
    stopRepeat();
    const step = () => {
      controller.press(key, true);
      repeatTimer = setTimeout(step, REPEAT_STEP_MS);
    };
    repeatTimer = setTimeout(step, REPEAT_DELAY_MS);
  }

  function stopRepeat(): void {
    if (repeatTimer === undefined) return;
    clearTimeout(repeatTimer);
    repeatTimer = undefined;
    controller.endRepeat();
  }

  $effect(() => stopRepeat);

  function activate(key: KeyDef): void {
    if (key.role === 'hide') controller.hideKey();
    else controller.press(key);
  }

  function pointerDown(event: PointerEvent, key: KeyDef): void {
    // The main button only. A touch or a pen contact is also button 0.
    if (event.button !== 0) return;
    event.preventDefault();
    rules.pointerDown(key.id);
    activate(key);
    if (key.role === 'backspace') startRepeat(key);
  }

  function pointerLeave(key: KeyDef): void {
    rules.pointerLeave(key.id);
    if (key.role === 'backspace') stopRepeat();
  }

  function pointerEnd(): void {
    rules.pointerUp();
    stopRepeat();
  }

  function pointerCancel(): void {
    rules.pointerCancel();
    stopRepeat();
  }

  function focusIn(event: FocusEvent): void {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>('[data-key-id]')?.dataset.keyId;
    if (id) stopId = id;
    // A key in the scroll area scrolls into view, below the sign row slot (section 5.3, rule 3).
    target.scrollIntoView?.({ block: 'nearest' });
  }

  function handlers(key: KeyDef) {
    return {
      onpointerdown: (event: PointerEvent) => pointerDown(event, key),
      onpointerleave: () => pointerLeave(key),
      onpointercancel: pointerCancel,
      onclick: (event: MouseEvent) => {
        if (rules.click(key.id, event.detail)) activate(key);
      },
    };
  }
</script>

<!-- A release outside a key still ends the press. -->
<svelte:window onpointerup={pointerEnd} />

<!-- The handlers only keep the focus where it is. The keys are buttons. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  id="ot-keyboard-panel"
  class="keyboard"
  class:short
  aria-label={keyboardText.panel}
  data-context={controller.context}
  style:--cap="{viewportHeight / 2}px"
  style:--rows={rowCount}
  style:--sign-rows={signRows}
  style:--sign-cols={wide ? 12 : 6}
  bind:this={root}
  bind:clientWidth={width}
  {@attach controller.panelRoot}
  onpointerdown={(event) => event.preventDefault()}
  onmousedown={(event) => event.preventDefault()}
  onfocusin={focusIn}
  onfocusout={(event) => controller.focusLeft(event.relatedTarget)}
>
  <div class="header">
    {#each layout?.pages ?? [] as candidate (candidate.id)}
      <button
        type="button"
        class="page"
        aria-pressed={candidate.id === page?.id}
        tabindex="-1"
        onclick={() => (controller.page = candidate.id)}
      >
        <span class="visually-hidden">{language?.keyName(candidate.tabNameId)} </span><span
          lang="te"
        >
          {candidate.tabGlyph}
        </span>
      </button>
    {/each}
    <button type="button" class="hide-button" tabindex="-1" onclick={() => controller.collapse()}>
      <span class="visually-hidden">{keyboardText.hide}</span><span aria-hidden="true">⌄</span>
    </button>
  </div>
  <p class="message"><span role="status">{controller.message}</span></p>
  <div class="scroll">
    <div class="slot">
      {#if showSigns}
        <div class="signs" role="group" aria-label={keyboardText.vowelSigns} bind:this={signGroup}>
          {#each optional?.keys ?? [] as key (key.id)}
            <Key
              {key}
              name={language?.keyName(key.nameId) ?? ''}
              unavailable={controller.unavailable.has(key.id)}
              tabstop={key.id === tabStop}
              {...handlers(key)}
            />
          {/each}
        </div>
      {/if}
    </div>
    {#each page ? [page] : [] as current (current.id)}
      {#each current.rows as row, index (index)}
        <div class="row">
          {#each row as key (key.id)}
            <Key
              {key}
              name={language?.keyName(key.nameId) ?? ''}
              unavailable={controller.unavailable.has(key.id)}
              tabstop={key.id === tabStop}
              {...handlers(key)}
            />
          {/each}
        </div>
      {/each}
    {/each}
  </div>
  <div class="row bottom">
    {#each layout?.bottomRow ?? [] as key (key.id)}
      <Key
        {key}
        name={language?.keyName(key.nameId) ?? ''}
        unavailable={controller.unavailable.has(key.id)}
        tabstop={key.id === tabStop}
        {...handlers(key)}
      />
    {/each}
  </div>
</section>

<style>
  .keyboard {
    /* Light theme: the pairs of section 7.4, item 2. */
    --panel: #d3d6dc;
    --key-bg: #fff;
    --key-fg: #111;
    --fn-bg: #d3d6dc;
    --fn-fg: #111;
    --key-line: #6b6f78;
    --sign-fg: #0a6cff;
    --press: #0a6cff;
    --on-press: #fff;
    --off-fg: #6b6f78;
    --off-fn-fg: #5c6069;
    --focus: #0a6cff;
    --gap: 5px;
    --key-border: 1px;
    --key-min: 40px;
    --key-max: 46px;
    /* Keys shrink first, to the minimum, so that the panel stays under the cap (rule 3). */
    --key-h: clamp(
      var(--key-min),
      calc((var(--cap) - 96px - var(--gap) * var(--rows)) / var(--rows)),
      var(--key-max)
    );
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    box-sizing: border-box;
    max-height: var(--cap);
    padding: 6px;
    color: var(--key-fg);
    background: var(--panel);
  }
  .short {
    --key-min: 32px;
    --key-max: 36px;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme='light'])) .keyboard {
      --panel: #2e2e31;
      --key-bg: #4a4a4e;
      --key-fg: #f2f2f2;
      --fn-bg: #2e2e31;
      --fn-fg: #f2f2f2;
      --key-line: #8a8a90;
      --sign-fg: #8ec2ff;
      --press: #4d9bff;
      --on-press: #111;
      --off-fg: #a8a8ae;
      --off-fn-fg: #9a9aa0;
      --focus: #8ec2ff;
    }
  }
  :global(:root[data-theme='dark']) .keyboard {
    --panel: #2e2e31;
    --key-bg: #4a4a4e;
    --key-fg: #f2f2f2;
    --fn-bg: #2e2e31;
    --fn-fg: #f2f2f2;
    --key-line: #8a8a90;
    --sign-fg: #8ec2ff;
    --press: #4d9bff;
    --on-press: #111;
    --off-fg: #a8a8ae;
    --off-fn-fg: #9a9aa0;
    --focus: #8ec2ff;
  }
  @media (prefers-contrast: more) {
    .keyboard {
      --key-border: 2px;
    }
  }
  .header {
    display: flex;
    flex: none;
    gap: var(--gap);
  }
  .page,
  .hide-button {
    min-height: 44px;
    padding: 0 12px;
    font: inherit;
    color: var(--key-fg);
    background: var(--key-bg);
    border: var(--key-border) solid var(--key-line);
    border-radius: var(--radius);
    touch-action: manipulation;
  }
  .page {
    flex: 1;
  }
  .page[aria-pressed='true'] {
    font-weight: 700;
    color: var(--on-press);
    background: var(--press);
    border-bottom: 3px solid currentColor;
  }
  .hide-button {
    min-width: 44px;
    margin-inline-start: auto;
    background: var(--fn-bg);
  }
  .page:focus-visible,
  .hide-button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
  .message {
    flex: none;
    height: 1.5rem;
    margin: 0;
    overflow: hidden;
  }
  .scroll {
    display: grid;
    flex: 1 1 auto;
    gap: var(--gap);
    align-content: start;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scroll-padding-top: calc(var(--key-h) * var(--sign-rows));
  }
  /* The slot keeps its height while the row hides, so keys do not move (section 7.4, item 1). */
  .slot {
    position: sticky;
    top: 0;
    z-index: 1;
    height: calc(var(--key-h) * var(--sign-rows) + var(--gap) * (var(--sign-rows) - 1));
    background: var(--panel);
  }
  .signs {
    display: grid;
    grid-template-columns: repeat(var(--sign-cols), minmax(0, 1fr));
    gap: var(--gap);
  }
  .row {
    display: flex;
    flex: none;
    gap: var(--gap);
  }
  .bottom {
    flex: none;
  }
  /* The hide key is for touch screens, the hide button for a fine pointer (section 5.1). */
  .bottom :global(.hide) {
    display: none;
  }
  @media (pointer: coarse) {
    .bottom :global(.hide) {
      display: block;
    }
    .hide-button {
      display: none;
    }
  }
  @media (forced-colors: active) {
    .page,
    .hide-button {
      color: ButtonText;
      background: ButtonFace;
      border-color: ButtonBorder;
    }
    .page[aria-pressed='true'] {
      color: HighlightText;
      background: Highlight;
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
