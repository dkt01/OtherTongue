<!--
  The keyboard panel (keyboard spec sections 4.2, 5.3, 7.1 to 7.5): header (page buttons, message
  line, hide button), sign row slot, the keys of the current page and the bottom row. The panel
  draws the layout once. Context changes only the sign row and the unavailable states.
  The arrow keys move focus in the rendered grid of buttons (7.2, item 4).
-->
<script lang="ts">
  import type { KeyDef } from '@othertongue/lang-te/keyboard';
  import { tick } from 'svelte';
  import { keyboardText } from '../i18n/en';
  import { createClickRules } from './click-rules';
  import { KEYBOARD_PANEL_ID, type KeyboardController } from './controller.svelte';
  import { moveFor, nextCell, type Cell } from './grid';
  import Key from './Key.svelte';

  let { controller }: { controller: KeyboardController } = $props();

  /** Hold-to-repeat on backspace: the first wait and the time between steps. */
  const REPEAT_DELAY_MS = 450;
  const REPEAT_STEP_MS = 80;
  /** The sign row has one row from this panel width (section 7.5). */
  const WIDE_PANEL_PX = 480;
  /** Below this viewport height the keys are shorter (section 7.5). */
  const SHORT_VIEWPORT_PX = 500;
  /** The gap between keys. The CSS gets it from here, so the sticky rule below uses the same. */
  const GAP_PX = 5;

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
  let scrollEl = $state.raw<HTMLElement>();
  let scrollAreaHeight = $state(0);
  let slotHeight = $state(0);
  let width = $state(Math.min(window.innerWidth, 720));
  let viewportHeight = $state(window.visualViewport?.height ?? window.innerHeight);
  let stopId = $state('');
  /** A fine pointer shows the hide button of the header, not the hide key (section 5.1). */
  const coarse = $derived(controller.coarse);

  const wide = $derived(width >= WIDE_PANEL_PX);
  const short = $derived(viewportHeight < SHORT_VIEWPORT_PX);
  const signRows = $derived(wide ? 1 : 2);
  /** The rows of the scroll area: the rows of the page and the rows of the sign slot. */
  const scrollRows = $derived((page?.rows.length ?? 0) + signRows);
  /** The scroll area shows the slot, one gap and one more slot height of keys (section 5.3). */
  const room = $derived(scrollAreaHeight >= 2 * slotHeight + GAP_PX);
  /**
   * The slot is sticky only while the sign row shows and there is room. Otherwise the slot would
   * cover the keys: it scrolls away with them (section 5.3).
   */
  const sticky = $derived(showSigns && room);

  /** The ids of the keys on screen. The tab stop is one of them. */
  const visible = $derived([
    ...(page?.rows.flat() ?? []),
    ...(layout?.bottomRow.filter((key) => coarse || key.role !== 'hide') ?? []),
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

  // With no room, the sign row slot would take the area. Open and hide with the first key row in
  // view, but only while the area is still near the top: a user who scrolled to a lower row keeps
  // that row. When the signs show, scroll up to them (section 5.3). One run for each change. While
  // a finger is down on a key, the keys must not move: the run waits for the last release.
  let signsBefore: boolean | undefined;
  $effect(() => {
    if (!scrollEl || slotHeight === 0) return;
    if (room) {
      signsBefore = undefined;
      return;
    }
    if (fingersDown > 0) return;
    const shown = showSigns;
    const changed = shown !== signsBefore;
    signsBefore = shown;
    if (!changed) return;
    const below = slotHeight + GAP_PX;
    if (shown) scrollEl.scrollTop = 0;
    else if (scrollEl.scrollTop < below) scrollEl.scrollTop = below;
  });

  // The sign row hides while a sign key has focus (section 7.2, item 11). This runs before the
  // DOM update, so the focused element is never removed.
  $effect.pre(() => {
    const active = document.activeElement;
    if (showSigns || !signGroup?.contains(active)) return;
    controller.panelUpdating = true;
    const next = firstKey && root?.querySelector<HTMLElement>(`[data-key-id="${firstKey.id}"]`);
    const signId = active?.closest<HTMLElement>('[data-key-id]')?.dataset.keyId;
    const sign = optional?.keys.find((candidate) => candidate.id === signId);
    next?.focus();
    controller.announceSignsHidden((sign && language?.keyName(sign.nameId)) ?? '');
    void tick().then(() => (controller.panelUpdating = false));
  });

  /** The pointers that are down on a key, by id. The count is state, so the scroll effect sees it. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- the count below is the state
  const down = new Set<number>();
  let fingersDown = $state(0);
  /**
   * The key under each pointer that is down. Firefox sets no `:active` when the press is cancelled
   * (the panel keeps the focus in the field), so the key gets `data-pressed` for the pressed style.
   */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing renders from it
  const pressed = new Map<number, HTMLElement>();
  const setDown = (id: number, on: boolean, el?: HTMLElement) => {
    pressed.get(id)?.removeAttribute('data-pressed');
    pressed.delete(id);
    if (on && el) {
      el.setAttribute('data-pressed', '');
      pressed.set(id, el);
    }
    if (on) down.add(id);
    else down.delete(id);
    fingersDown = down.size;
  };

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

  // The cleanup runs when the panel goes away: a repeat must not outlive it.
  $effect(() => () => stopRepeat());

  /**
   * Touch and pen presses on keys of the scroll area wait for the release (section 4.2). One entry
   * for each finger, in the order of the presses. A key that types on pointerdown joins the line
   * as a finished entry while the line is not empty.
   */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing renders from it
  const pending = new Map<number, { key: KeyDef; el: HTMLElement; done: boolean }>();

  function activate(key: KeyDef): void {
    if (key.role === 'hide') controller.hideKey();
    else controller.press(key);
  }

  /**
   * Types the finished presses from the front, so that the order of typing is the order of the
   * presses. A press that is still down stops the line: a later finished press waits for it. A
   * cancel or a leave drops its entry, and the line moves on. So does a key that left the DOM.
   */
  function flushPending(): void {
    for (const [id, press] of pending) {
      if (!press.done && !press.el.isConnected) pending.delete(id);
    }
    for (const [id, press] of pending) {
      if (!press.done) return;
      pending.delete(id);
      activate(press.key);
    }
  }

  // A sign key can leave the DOM under a finger. Its press is dropped when the row hides.
  $effect(() => {
    void showSigns;
    void tick().then(flushPending);
  });

  function pointerDown(event: PointerEvent, key: KeyDef, inScroll: boolean): void {
    // The main button only. A touch or a pen contact is also button 0.
    if (event.button !== 0) return;
    event.preventDefault();
    // The hide key acts on click only, so that a press that slides off it does nothing.
    if (key.role === 'hide') {
      rules.clickOnlyDown(key.id);
      return;
    }
    rules.pointerDown(key.id);
    setDown(event.pointerId, true, event.currentTarget as HTMLElement);
    // A drag that scrolls the key area must not type the key under the finger: a touch or a pen
    // on a scrolling area types on release, unless a cancel or a leave comes first.
    const waits =
      inScroll &&
      event.pointerType !== 'mouse' &&
      scrollEl &&
      scrollEl.scrollHeight > scrollEl.clientHeight;
    flushPending();
    const el = event.currentTarget as HTMLElement;
    if (waits) {
      pending.set(event.pointerId, { key, el, done: false });
      return;
    }
    if (pending.size > 0) {
      // An earlier press still waits: this key types after it, and no repeat starts.
      pending.set(event.pointerId, { key, el, done: true });
      return;
    }
    activate(key);
    if (key.role === 'backspace') startRepeat(key);
  }

  function pointerLeave(event: PointerEvent, key: KeyDef): void {
    rules.pointerLeave(key.id);
    // A finished press stays: the release came first and only the line holds it back.
    if (!pending.get(event.pointerId)?.done) pending.delete(event.pointerId);
    flushPending();
    if (key.role === 'backspace') stopRepeat();
  }

  function pointerEnd(event: PointerEvent): void {
    setDown(event.pointerId, false);
    rules.pointerUp();
    stopRepeat();
    const press = pending.get(event.pointerId);
    if (!press) return;
    if (press.done) {
      flushPending();
      return;
    }
    // A touch is captured by the key: a release off the key does not type.
    const box = press.el.getBoundingClientRect();
    const on =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (on) press.done = true;
    else pending.delete(event.pointerId);
    flushPending();
  }

  function pointerCancel(event: PointerEvent): void {
    setDown(event.pointerId, false);
    pending.delete(event.pointerId);
    flushPending();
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

  /**
   * A page button selects its page. The keys of the old page leave the DOM: if one of them has
   * focus, focus moves to the page button first. Otherwise the browser drops the focus to `body`
   * and the focus-leave check closes the panel (section 7.2, items 6 and 8).
   */
  function selectPage(id: string, button: HTMLElement): void {
    if (scrollEl?.contains(document.activeElement)) button.focus();
    controller.page = id;
  }

  /** The blocks of the grid, in DOM order: the header, the sign row, the page rows, the bottom row. */
  const BLOCKS = '.header, .signs, .row';

  /** Arrow keys, Home, End and Escape (section 7.2, items 4 and 7). */
  function keyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.shiftKey) return;
    const from = (event.target as HTMLElement).closest('button');
    if (!from || !root?.contains(from)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      controller.returnToField();
      return;
    }
    // Ctrl changes only Home and End.
    if (event.ctrlKey && event.key !== 'Home' && event.key !== 'End') return;
    const move = moveFor(event.key, event.ctrlKey);
    if (!move) return;
    event.preventDefault();
    // Buttons that do not render (the hide key or the hide button, by pointer type) have no box.
    const blocks = [...root.querySelectorAll(BLOCKS)];
    const cells = [...root.querySelectorAll<HTMLButtonElement>('button')]
      .map((button) => ({ button, rect: button.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width > 0 && rect.height > 0)
      .map(({ button, rect }) => ({
        button,
        band: blocks.indexOf(button.closest(BLOCKS)!),
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      }));
    const current = cells.find((cell) => cell.button === from);
    if (!current) return;
    nextCell<Cell & { button: HTMLButtonElement }>(cells, current, move).button.focus();
  }

  function handlers(key: KeyDef, inScroll: boolean) {
    return {
      onpointerdown: (event: PointerEvent) => pointerDown(event, key, inScroll),
      onpointerleave: (event: PointerEvent) => pointerLeave(event, key),
      onclick: (event: MouseEvent) => {
        if (rules.click(key.id, event.detail)) activate(key);
      },
    };
  }
</script>

{#snippet keyView(key: KeyDef, inScroll: boolean)}
  <Key
    {key}
    name={language?.keyName(key.nameId) ?? ''}
    unavailable={controller.unavailable.has(key.id)}
    tabstop={key.id === tabStop}
    {...handlers(key, inScroll)}
  />
{/snippet}

<!-- A release or a cancel outside a key still ends the press. -->
<svelte:window onpointerup={pointerEnd} onpointercancel={pointerCancel} />

<!-- The handlers only keep the focus where it is. The keys are buttons. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  id={KEYBOARD_PANEL_ID}
  class="keyboard"
  class:short
  aria-label={keyboardText.panel}
  data-context={controller.context}
  style:--cap="calc({viewportHeight / 2}px - env(safe-area-inset-bottom, 0px))"
  style:--gap="{GAP_PX}px"
  style:--rows={scrollRows}
  style:--sign-rows={signRows}
  style:--sign-cols={wide ? 12 : 6}
  bind:this={root}
  bind:clientWidth={width}
  {@attach controller.panelRoot}
  onpointerdown={(event) => event.preventDefault()}
  onmousedown={(event) => event.preventDefault()}
  onkeydown={keyDown}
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
        onclick={(event) => selectPage(candidate.id, event.currentTarget)}
      >
        <span class="visually-hidden">{language?.keyName(candidate.tabNameId)} </span><span
          lang="te"
        >
          {candidate.tabGlyph}
        </span>
      </button>
    {/each}
    <p class="message"><span role="status">{controller.message}</span></p>
    <button type="button" class="hide-button" tabindex="-1" onclick={() => controller.collapse()}>
      <span class="visually-hidden">{keyboardText.hide}</span><span aria-hidden="true">⌄</span>
    </button>
  </div>
  <div class="scroll" class:sticky bind:this={scrollEl} bind:clientHeight={scrollAreaHeight}>
    <div class="slot" bind:clientHeight={slotHeight}>
      {#if showSigns}
        <div class="signs" role="group" aria-label={keyboardText.vowelSigns} bind:this={signGroup}>
          {#each optional?.keys ?? [] as key (key.id)}
            {@render keyView(key, true)}
          {/each}
        </div>
      {/if}
    </div>
    {#if page}
      {#each page.rows as row, index (index)}
        <div class="row">
          {#each row as key (key.id)}
            {@render keyView(key, true)}
          {/each}
        </div>
      {/each}
    {/if}
  </div>
  <div class="row bottom">
    {#each layout?.bottomRow ?? [] as key (key.id)}
      {@render keyView(key, false)}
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
    --key-border: 1px;
    --key-min: 40px;
    --key-max: 46px;
    /* The panel padding above and below the rows. */
    --pad: 6px;
    /*
     * The header row has the height of a key on a touch screen (--head-keys: 1 row of keys). With
     * a fine pointer it holds the 44 px hide button (--head-fixed), and so it is not a key row.
     */
    --head-fixed: 44px;
    --head-keys: 0;
    /*
     * Keys shrink first, to the minimum, so that the panel stays under the cap (rule 3). The cap
     * minus the fixed parts (padding on both sides, the header if fixed, the gaps: one under the
     * header, one above the bottom row, one between each two rows of the scroll area), divided by
     * the key rows: --rows of the scroll area, the bottom row and the header if it uses keys.
     */
    --key-h: clamp(
      var(--key-min),
      calc(
        (var(--cap) - var(--pad) * 2 - var(--head-fixed) - var(--gap) * (var(--rows) + 1)) /
          (var(--rows) + 1 + var(--head-keys))
      ),
      var(--key-max)
    );
    /* The header row: the height of a key on a touch screen, else the hide button. */
    --head-h: var(--head-fixed);
    /* The sign slot keeps its height when the sign row hides (section 7.4, item 1). */
    --slot-h: calc(var(--key-h) * var(--sign-rows) + var(--gap) * (var(--sign-rows) - 1));
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    box-sizing: border-box;
    max-height: var(--cap);
    padding: var(--pad) 6px;
    color: var(--key-fg);
    background: var(--panel);
  }
  .short {
    --key-min: 32px;
    --key-max: 36px;
    --pad: 4px;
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
    padding: 0 12px;
    font: inherit;
    color: var(--key-fg);
    background: var(--key-bg);
    border: var(--key-border) solid var(--key-line);
    border-radius: var(--c-shape-radius-chip);
    touch-action: manipulation;
  }
  .page {
    flex: none;
    min-height: var(--key-h);
  }
  .page[aria-pressed='true'] {
    font-weight: 700;
    color: var(--on-press);
    background: var(--press);
    border-bottom: 3px solid currentColor;
  }
  .hide-button {
    flex: none;
    min-width: 44px;
    min-height: 44px;
    background: var(--fn-bg);
  }
  .page:focus-visible,
  .hide-button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
  /*
   * The text wraps in the free width of the header row, in two lines at most. The header height
   * is in --key-h, so a long message does not grow it. A screen reader reads the whole text.
   */
  .message {
    display: -webkit-box;
    flex: 1 1 0;
    min-width: 0;
    max-height: var(--head-h);
    align-self: center;
    margin: 0;
    overflow: hidden;
    font-size: 0.8125rem;
    line-height: 1.15;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  .scroll {
    display: grid;
    /* A wide label must not make the column wider than the panel. */
    grid-template-columns: minmax(0, 1fr);
    flex: 1 1 auto;
    gap: var(--gap);
    align-content: start;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    /* Room for the focus outline (2 px outline, 2 px offset) at the sides and the bottom. */
    padding: 0 4px 4px;
    margin: 0 -4px -4px;
    scroll-padding: 4px 0;
  }
  /* A key that scrolls into view stops below the sticky slot, its gap and the focus outline. */
  .sticky {
    scroll-padding-top: calc(var(--slot-h) + var(--gap) + 4px);
  }
  /* The slot keeps its height while the row hides, so keys do not move (section 7.4, item 1). */
  .slot {
    height: var(--slot-h);
    background: var(--panel);
  }
  .sticky .slot {
    position: sticky;
    top: 0;
    z-index: 1;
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
    .keyboard {
      --head-fixed: 0px;
      --head-keys: 1;
      --head-h: var(--key-h);
    }
    .bottom :global(.hide) {
      display: block;
    }
    .hide-button {
      display: none;
    }
  }
  /* A safety net (section 7.4, item 8): nothing in the panel animates now, and this keeps it so. */
  @media (prefers-reduced-motion: reduce) {
    .keyboard,
    .keyboard :global(*) {
      transition: none !important;
      animation: none !important;
      scroll-behavior: auto !important;
    }
  }
  @media (forced-colors: active) {
    .page,
    .hide-button {
      color: ButtonText;
      background: ButtonFace;
      border-color: ButtonBorder;
    }
    /*
     * The current page shows a fill of `Highlight` (design standard, "Forced colors", rule 4). A
     * browser paints a plate of `Canvas` behind each text, and the plate hides a label of
     * `HighlightText`. `forced-color-adjust: none` stops the plate. The browser then changes no
     * color of the button, so this rule sets each one. The bar under the label is `HighlightText`.
     */
    .page[aria-pressed='true'] {
      forced-color-adjust: none;
      color: HighlightText;
      background: Highlight;
      border-color: ButtonBorder ButtonBorder HighlightText;
      outline-color: CanvasText;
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
