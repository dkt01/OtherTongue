import 'fake-indexeddb/auto';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSettingsStore, type SettingsStore } from '../settings/settings.svelte';
import { KeyboardController, KEYBOARD_PANEL_ID } from './controller.svelte';
import { createKeyboardMode, type ModeSettings, type PointerQuery } from './mode.svelte';
import KeyboardPanel from './KeyboardPanel.svelte';
import KeyboardToggle from './KeyboardToggle.svelte';
import { keyboardTarget } from './keyboardTarget';
import { keyboardLanguages } from './languages';
import { typesCharacter } from './physical-keys';

// Keyboard spec sections 5.1 (both tables), 7.6 and 4.1.1 (test 7), with the real Telugu layout.

/** A fake `(pointer: coarse)` query that tests can flip. */
function pointer(coarse: boolean) {
  const listeners = new Set<() => void>();
  const query: PointerQuery & { matches: boolean; flip(to: boolean): void } = {
    matches: coarse,
    addEventListener: (_type, listener) => void listeners.add(listener),
    removeEventListener: (_type, listener) => void listeners.delete(listener),
    flip(to) {
      query.matches = to;
      listeners.forEach((listener) => listener());
    },
  };
  return query;
}

const stores: SettingsStore[] = [];
let dbCounter = 0;
function store(name = `kb-mode-${dbCounter++}`) {
  const s = createSettingsStore(name);
  stores.push(s);
  return { name, s };
}

let cleanups: (() => void)[] = [];

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => run());
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
});

afterEach(async () => {
  cleanups.forEach((cleanup) => cleanup());
  cleanups = [];
  document.body.replaceChildren();
  while (stores.length) await stores.pop()?.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

interface Options {
  coarse?: boolean;
  mode?: 'auto' | 'system';
  hidden?: boolean;
  hintSeen?: boolean;
  settings?: ModeSettings;
}

async function setup({ coarse = false, mode, hidden, hintSeen, settings }: Options = {}) {
  const query = pointer(coarse);
  const { s } = store();
  const use = settings ?? s;
  if (!settings) await use.ready;
  if (mode) await use.set('keyboardMode', mode);
  if (hidden) await use.set('keyboardHidden', hidden);
  if (hintSeen) await use.set('keyboardHintSeen', hintSeen);
  const controller = new KeyboardController(keyboardLanguages, {
    settings: () => use,
    pointer: query,
  });
  cleanups.push(() => controller.destroy());
  return { controller, query, settings: use };
}

/** A field, its real toggle and the real panel, wired to the controller. */
async function field(controller: KeyboardController, { panel = true } = {}) {
  const input = document.createElement('input');
  document.body.append(input);
  const toggle = mount(KeyboardToggle, { target: document.body, props: { controller } });
  cleanups.push(() => void unmount(toggle));
  cleanups.push(keyboardTarget({ lang: 'te' }, controller)(input));
  if (panel) {
    const view = mount(KeyboardPanel, { target: document.body, props: { controller } });
    cleanups.push(() => void unmount(view));
  }
  flushSync();
  return { input, button: document.querySelector<HTMLButtonElement>('[data-keyboard-toggle]')! };
}

async function focus(controller: KeyboardController, input: HTMLInputElement) {
  input.focus();
  await controller.focus(input);
  flushSync();
}

const key = (id: string) => document.querySelector<HTMLButtonElement>(`[data-key-id="te-${id}"]`)!;
const press = (el: Element, type = 'pointerdown') =>
  el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
/** End a press at once, so that a later focus-out is not held back until the press ends. */
const endPress = () => document.dispatchEvent(new Event('pointercancel'));

describe('the first table of section 5.1', () => {
  it('auto on a touch device: the panel shows and the field has inputmode none', async () => {
    const { controller } = await setup({ coarse: true });
    const { input } = await field(controller);
    await focus(controller, input);
    expect(controller.open).toBe(true);
    expect(input.inputMode).toBe('none');
  });

  it('auto on a fine pointer: the panel shows and the field keeps inputmode text', async () => {
    const { controller } = await setup();
    const { input } = await field(controller);
    await focus(controller, input);
    expect(controller.open).toBe(true);
    expect(input.inputMode).toBe('text');
  });

  it('system on a touch device: no panel, inputmode text', async () => {
    const { controller } = await setup({ coarse: true, mode: 'system' });
    const { input } = await field(controller);
    await focus(controller, input);
    expect(controller.open).toBe(false);
    expect(input.inputMode).toBe('text');
  });

  it('system on a fine pointer: no panel, inputmode text', async () => {
    const { controller } = await setup({ mode: 'system' });
    const { input } = await field(controller);
    await focus(controller, input);
    expect(controller.open).toBe(false);
    expect(input.inputMode).toBe('text');
  });

  it('waits for the settings before the first decision', async () => {
    let finish!: () => void;
    const late: ModeSettings = {
      // Like the real store: the default until the settings are read.
      get: (name) => (name === 'keyboardMode' && late.loaded ? 'system' : 'auto') as never,
      set: async () => {},
      ready: new Promise<void>((resolve) => (finish = resolve)),
      loaded: false,
    };
    const { controller } = await setup({ settings: late });
    const { input } = await field(controller);
    input.focus();
    const deciding = controller.focus(input);
    expect(controller.open).toBe(false);
    Object.assign(late, { loaded: true });
    finish();
    await deciding;
    // With the default `auto`, the panel would open. The stored `system` keeps it closed.
    expect(controller.open).toBe(false);
  });
});

describe('the second table of section 5.1', () => {
  it('hide key (touch): closes, focus on the toggle, no field focus', async () => {
    const { controller } = await setup({ coarse: true });
    const { input, button } = await field(controller);
    await focus(controller, input);
    key('hide').click();
    flushSync();
    expect(controller.open).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(document.activeElement).not.toBe(input);
    // A new tap on the field opens the panel again.
    await focus(controller, input);
    expect(controller.open).toBe(true);
  });

  it('hide button (fine pointer): focus stays in the field, and the state is saved', async () => {
    const { controller, settings } = await setup();
    const { input } = await field(controller);
    await focus(controller, input);
    document.querySelector<HTMLButtonElement>('.hide-button')!.click();
    expect(controller.open).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(settings.get('keyboardHidden')).toBe(true);
    // The next focus stays hidden.
    input.blur();
    await focus(controller, input);
    expect(controller.open).toBe(false);
  });

  it('hide button from the keyboard: focus goes to the toggle', async () => {
    const { controller } = await setup();
    const { input, button } = await field(controller);
    await focus(controller, input);
    const hide = document.querySelector<HTMLButtonElement>('.hide-button')!;
    hide.focus();
    hide.click();
    flushSync();
    expect(document.activeElement).toBe(button);
  });

  it('the hidden state and the mode survive a reload, with no network', async () => {
    const offline = vi.fn(() => Promise.reject(new TypeError('offline')));
    vi.stubGlobal('fetch', offline);
    const { name, s } = store();
    await s.ready;
    await s.set('keyboardMode', 'system');
    await s.set('keyboardHidden', true);
    await s.close();
    const again = createSettingsStore(name);
    stores.push(again);
    await again.ready;
    const mode = createKeyboardMode(again, pointer(false));
    expect(mode.mode).toBe('system');
    expect(mode.hidden).toBe(true);
    expect(offline).not.toHaveBeenCalled();
  });

  it('the hidden state does not hide the panel on a touch device', async () => {
    const { controller } = await setup({ coarse: true, hidden: true });
    const { input } = await field(controller);
    await focus(controller, input);
    expect(controller.open).toBe(true);
  });

  describe('toggle, pointer press', () => {
    it('in auto mode, a press switches to the system keyboard and back', async () => {
      const { controller } = await setup({ coarse: true });
      const { input, button } = await field(controller);
      await focus(controller, input);
      const blur = vi.spyOn(input, 'blur');
      press(button);
      flushSync();
      expect(blur).toHaveBeenCalled();
      expect(input.inputMode).toBe('text');
      expect(controller.open).toBe(false);
      expect(document.activeElement).toBe(input);
      press(button);
      flushSync();
      expect(input.inputMode).toBe('none');
      expect(controller.open).toBe(true);
      expect(document.activeElement).toBe(input);
    });

    it('in system mode, a press opens the panel for this focus only and writes no setting', async () => {
      const { controller, settings } = await setup({ mode: 'system' });
      const { input, button } = await field(controller);
      await focus(controller, input);
      press(button);
      endPress();
      flushSync();
      expect(controller.open).toBe(true);
      expect(input.inputMode).toBe('none');
      expect(settings.get('keyboardMode')).toBe('system');
      input.blur();
      controller.focusLeft(null);
      await focus(controller, input);
      expect(controller.open).toBe(false);
      expect(input.inputMode).toBe('text');
    });

    it('keeps the panel through the blur, and ends an IME composition', async () => {
      const { controller } = await setup({ coarse: true });
      const { input, button } = await field(controller);
      await focus(controller, input);
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      press(button);
      expect(controller.target).toBe(input);
      key('ka').click();
      expect(input.value).toBe('క');
    });

    it('the click after the press does not press again', async () => {
      const { controller } = await setup({ coarse: true });
      const { input, button } = await field(controller);
      await focus(controller, input);
      press(button);
      press(button, 'pointerup');
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      flushSync();
      expect(controller.open).toBe(false);
      expect(document.activeElement).toBe(input);
    });
  });
});

describe('the toggle (section 7.6)', () => {
  it('has the name, aria-controls and aria-expanded', async () => {
    const { controller } = await setup();
    const { input, button } = await field(controller);
    expect(button.getAttribute('aria-label')).toBe('Telugu keys');
    expect(button.getAttribute('aria-controls')).toBe(KEYBOARD_PANEL_ID);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    await focus(controller, input);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(KEYBOARD_PANEL_ID)).toBeTruthy();
  });

  it('is directly after the field', async () => {
    const { controller } = await setup();
    const { input, button } = await field(controller);
    expect(input.nextElementSibling?.contains(button)).toBe(true);
  });

  it('test 7 of section 4.1.1: Enter on the toggle moves focus to the first key', async () => {
    const { controller } = await setup();
    const { input, button } = await field(controller);
    await focus(controller, input);
    button.focus();
    // Enter and Space send a click with no detail.
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    await vi.waitFor(() => expect(document.activeElement).toBe(key('ka')));
    key('ka').click();
    expect(input.value).toBe('క');
  });

  it('opens a closed panel on keyboard activation, in system mode too', async () => {
    const { controller } = await setup({ mode: 'system' });
    const { input, button } = await field(controller, { panel: false });
    await focus(controller, input);
    expect(controller.open).toBe(false);
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    await vi.waitFor(() => expect(controller.loaded).not.toBeNull());
    // The dock mounts the panel after the language loaded.
    const view = mount(KeyboardPanel, { target: document.body, props: { controller } });
    cleanups.push(() => void unmount(view));
    flushSync();
    expect(document.activeElement).toBe(key('ka'));
    expect(controller.open).toBe(true);
  });

  it('moves focus into the panel on keyboard activation, also for a field that is not the target', async () => {
    const { controller } = await setup();
    const { input, button } = await field(controller, { panel: false });
    expect(controller.target).toBeNull();
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    await vi.waitFor(() => expect(controller.loaded).not.toBeNull());
    // The dock mounts the panel after the language loaded.
    const view = mount(KeyboardPanel, { target: document.body, props: { controller } });
    cleanups.push(() => void unmount(view));
    flushSync();
    expect(document.activeElement).toBe(key('ka'));
    expect(controller.target).toBe(input);
  });

  it('moves focus into the panel when another field was the target', async () => {
    const { controller } = await setup();
    const { input, button } = await field(controller);
    const other = document.createElement('input');
    document.body.append(other);
    cleanups.push(keyboardTarget({ lang: 'te' }, controller)(other));
    await focus(controller, other);
    expect(controller.target).toBe(other);
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    await vi.waitFor(() => expect(document.activeElement).toBe(key('ka')));
    expect(controller.target).toBe(input);
  });

  it('opens and loads on a pointer press, on an unfocused field in system mode', async () => {
    const { controller } = await setup({ mode: 'system' });
    const { input, button } = await field(controller, { panel: false });
    expect(controller.loaded).toBeNull();
    press(button);
    flushSync();
    expect(controller.open).toBe(true);
    expect(input.inputMode).toBe('none');
    await vi.waitFor(() => expect(controller.loaded).not.toBeNull());
  });

  it('opens and loads on a pointer press, with the desktop panel hidden', async () => {
    const { controller } = await setup({ hidden: true });
    const { input, button } = await field(controller, { panel: false });
    press(button);
    flushSync();
    expect(controller.open).toBe(true);
    expect(input.inputMode).toBe('none');
    await vi.waitFor(() => expect(controller.loaded).not.toBeNull());
  });

  it('does not collapse an open panel on keyboard activation', async () => {
    const { controller } = await setup();
    const { input, button } = await field(controller);
    await focus(controller, input);
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    flushSync();
    expect(controller.open).toBe(true);
  });

  it('keeps the focus-leave check: the toggle is in the field group', async () => {
    const { controller } = await setup();
    const { input, button } = await field(controller);
    await focus(controller, input);
    button.focus();
    expect(controller.target).toBe(input);
    expect(controller.open).toBe(true);
  });
});

describe('the Alt+Down hint', () => {
  const hint = () => document.querySelector('[data-keyboard-hint]');

  it('shows on a fine pointer, and the field refers to it', async () => {
    const { controller } = await setup();
    const { input } = await field(controller);
    flushSync();
    expect(hint()?.textContent?.trim()).toBe('Alt+Down: Telugu keys');
    expect(input.getAttribute('aria-describedby')).toBe(hint()!.id);
  });

  it('says Option+Down on a Mac', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { controller } = await setup();
    await field(controller);
    expect(hint()?.textContent?.trim()).toBe('Option+Down: Telugu keys');
  });

  it('has no hint on a touch device', async () => {
    const { controller } = await setup({ coarse: true });
    const { input } = await field(controller);
    expect(hint()).toBeNull();
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('keeps other ids in aria-describedby, and drops its own after Alt+Down', async () => {
    const { controller, settings } = await setup();
    const { input } = await field(controller);
    input.setAttribute('aria-describedby', 'mine');
    await focus(controller, input);
    expect(input.getAttribute('aria-describedby')).toBe(`mine ${hint()!.id}`);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }),
    );
    await vi.waitFor(() => expect(settings.get('keyboardHintSeen')).toBe(true));
    flushSync();
    expect(input.getAttribute('aria-describedby')).toBe('mine');
    // The hint stays visible.
    expect(hint()).not.toBeNull();
  });

  it('is not referenced when it was seen before', async () => {
    const { controller } = await setup({ hintSeen: true });
    const { input } = await field(controller);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('a physical keyboard on a touch device (Q10 and its detail)', () => {
  const keydown = (el: Element, init: KeyboardEventInit) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));

  it.each([
    ['a letter', { key: 'a' }],
    ['a Telugu letter', { key: 'క' }],
    ['Space', { key: ' ' }],
    ['an IME key', { key: 'Process' }],
  ])('%s collapses the panel for this focus', async (_name, init) => {
    const { controller } = await setup({ coarse: true });
    const { input } = await field(controller);
    await focus(controller, input);
    keydown(input, init);
    flushSync();
    expect(controller.open).toBe(false);
    expect(controller.target).toBe(input);
  });

  it.each([
    'Tab',
    'ArrowLeft',
    'ArrowDown',
    'Home',
    'End',
    'PageUp',
    'PageDown',
    'Escape',
    'Enter',
    'Backspace',
    'Delete',
    'F5',
    'Shift',
    'Control',
  ])('%s does not collapse it', async (name) => {
    const { controller } = await setup({ coarse: true });
    const { input } = await field(controller);
    await focus(controller, input);
    keydown(input, { key: name });
    expect(controller.open).toBe(true);
  });

  it.each([{ ctrlKey: true }, { altKey: true }, { metaKey: true }])(
    'a character with %o does not collapse it',
    async (modifier) => {
      const { controller } = await setup({ coarse: true });
      const { input } = await field(controller);
      await focus(controller, input);
      keydown(input, { key: 'a', ...modifier });
      expect(controller.open).toBe(true);
    },
  );

  it('a key in the panel does not collapse it', async () => {
    const { controller } = await setup({ coarse: true });
    const { input } = await field(controller);
    await focus(controller, input);
    keydown(key('ka'), { key: 'a' });
    expect(controller.open).toBe(true);
  });

  it('does not collapse it on a fine pointer', async () => {
    const { controller } = await setup();
    const { input } = await field(controller);
    await focus(controller, input);
    keydown(input, { key: 'a' });
    expect(controller.open).toBe(true);
  });

  it('a tap on the field, or the toggle, brings the panel back', async () => {
    const { controller } = await setup({ coarse: true });
    const { input, button } = await field(controller);
    await focus(controller, input);
    keydown(input, { key: 'a' });
    // The field keeps focus: a tap gives no `focusin`.
    press(input);
    flushSync();
    expect(controller.open).toBe(true);
    keydown(input, { key: 'a' });
    press(button);
    flushSync();
    expect(controller.open).toBe(true);
  });

  it('stays collapsed when focus returns to the field from the toggle', async () => {
    const { controller } = await setup({ coarse: true });
    const { input, button } = await field(controller);
    await focus(controller, input);
    keydown(input, { key: 'a' });
    button.focus();
    await focus(controller, input);
    expect(controller.open).toBe(false);
  });
});

describe('a change of pointer type', () => {
  it('updates inputmode and the hide control without a reload', async () => {
    const { controller, query } = await setup();
    const { input } = await field(controller);
    await focus(controller, input);
    expect(input.inputMode).toBe('text');
    expect(controller.coarse).toBe(false);
    query.flip(true);
    flushSync();
    expect(input.inputMode).toBe('none');
    expect(controller.coarse).toBe(true);
    await tick();
    expect(document.querySelector('[data-keyboard-hint]')).toBeNull();
    query.flip(false);
    await tick();
    expect(input.inputMode).toBe('text');
    expect(document.querySelector('[data-keyboard-hint]')).not.toBeNull();
  });

  it('shows a panel that the hidden state held back, on a change to touch', async () => {
    const { controller, query } = await setup({ hidden: true });
    const { input } = await field(controller);
    await focus(controller, input);
    expect(controller.open).toBe(false);
    query.flip(true);
    expect(controller.open).toBe(true);
    await vi.waitFor(() => expect(controller.loaded).not.toBeNull());
  });
});

describe('typesCharacter', () => {
  it('counts code points, not code units', () => {
    expect(typesCharacter(new KeyboardEvent('keydown', { key: '😀' }))).toBe(true);
    expect(typesCharacter(new KeyboardEvent('keydown', { key: 'Dead' }))).toBe(false);
  });
});
