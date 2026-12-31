/**
 * The keyboard controller (keyboard spec sections 4.2, 4.3 and 7.3). One exists for the app.
 * Features do not use it: they attach a field with `keyboardTarget`. The field is the only
 * source of the text. The controller holds no copy.
 */

import type {
  Composer,
  Edit,
  EditState,
  KeyboardLayout,
  KeyDef,
} from '@othertongue/lang-te/keyboard';
import { keyboardText as text } from '../i18n/en';
import { showCaretLine } from './caret-line';
import { getSettings } from '../settings/settings.svelte';
import { keyboardLanguages, type KeyboardLanguage, type KeyboardLanguages } from './languages';
import {
  createKeyboardMode,
  memorySettings,
  type KeyboardModeState,
  type ModeSettings,
  type PointerQuery,
} from './mode.svelte';

/** The `id` of the panel. The toggle refers to it with `aria-controls` (section 7.6). */
export const KEYBOARD_PANEL_ID = 'ot-keyboard-panel';

/** What the controller reads of the settings and of the device. Tests give their own. */
export interface KeyboardEnv {
  /** The settings store. Default: settings in memory. */
  settings?: () => ModeSettings;
  /** The `(pointer: coarse)` query. Default: the one of the window. */
  pointer?: PointerQuery | null;
}

/** How a person chose the input method of one field, for the current focus (section 5.1). */
type Override = { field: KeyboardField; value: 'panel' | 'system' };

export type KeyboardField = HTMLInputElement | HTMLTextAreaElement;

export interface KeyboardTargetOptions {
  /** Selects the language module. */
  lang: 'te';
  /** The Enter key of the panel. */
  onsubmit?: () => void;
  /** First page for this field. Default: the default page of the layout. */
  page?: string;
}

export interface AttachedField {
  options: KeyboardTargetOptions;
  /** An IME composition is open in the field. */
  composing: boolean;
}

interface Loaded {
  engine: typeof import('@othertongue/lang-te/keyboard');
  language: KeyboardLanguage;
}

/** The toggle of a field: directly after it, or inside the element directly after it. */
export function toggleOf(field: KeyboardField): Element | null {
  const next = field.nextElementSibling;
  const selector = '[data-keyboard-toggle]';
  return next?.matches(selector) ? next : (next?.querySelector(selector) ?? null);
}

/** The visible hint of the toggle: in the element after the field, or directly after the toggle. */
function hintOf(field: KeyboardField): Element | null {
  const selector = '[data-keyboard-hint]';
  const toggle = toggleOf(field);
  const after = toggle?.nextElementSibling;
  return (
    field.nextElementSibling?.querySelector(selector) ?? (after?.matches(selector) ? after : null)
  );
}

function editState(field: KeyboardField): EditState {
  const end = field.value.length;
  return {
    text: field.value,
    start: field.selectionStart ?? end,
    end: field.selectionEnd ?? end,
  };
}

function apply(field: KeyboardField, edit: Edit): void {
  field.setRangeText(edit.insert, edit.from, edit.to);
  field.setSelectionRange(edit.caret, edit.caret);
  let inputType = edit.replaces ? 'insertReplacementText' : 'insertText';
  if (edit.insert === '') inputType = 'deleteContentBackward';
  const init = { bubbles: true, inputType, data: edit.insert || null };
  field.dispatchEvent(new InputEvent('input', init));
}

/**
 * How long a touch press stays down after `pointerup`. A touch tap moves focus and sends the
 * click a short time after `pointerup` (the browser's tap delay is up to about 300 ms). Closing
 * earlier would move the page under the finger before the click.
 */
const PRESS_TAIL_MS = 300;

export class KeyboardController {
  target = $state.raw<KeyboardField | null>(null);
  /** The panel is visible. */
  open = $state(false);
  page = $state('');
  /** `composer.context(before)`. Drives the sign row and the unavailable keys. */
  context = $state('');
  /** The visible message line of the panel (section 7.1, item 9). */
  message = $state('');
  /** Ids of the keys that the composer ignores here, or of all keys in a read-only field. */
  // A set that is replaced as a whole, never changed: `$state.raw` tracks the assignment.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  unavailable = $state.raw<ReadonlySet<string>>(new Set());
  /** The two hidden live regions (section 7.3, item 1). */
  live = $state.raw<readonly [string, string]>(['', '']);
  loaded = $state.raw<Loaded | null>(null);
  /** Text to show if the keyboard did not load. */
  loadError = $state('');
  /** The same text, for the dock. The dock does not import the catalog. */
  readonly loadFailedText = text.loadFailed;
  /** Announce an accepted key also while focus is in the field (decision Q9). */
  announceInField = true;
  /** Set while the panel redraws and so moves focus itself (section 4.1.1). */
  panelUpdating = false;

  /** The person chose the panel or the system keyboard for the focused field. */
  override = $state.raw<Override | null>(null);
  /** A physical key collapsed the panel on a touch device. The toggle or a tap brings it back. */
  collapsed = $state(false);

  readonly #languages: KeyboardLanguages;
  /**
   * The mode, the hidden state, the hint flag and the pointer type. Made in the constructor:
   * a reactive value that is first made inside an effect is not tracked by that effect.
   */
  readonly state: KeyboardModeState;
  // Not reactive on purpose: nothing renders from it.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #fields = new Map<EventTarget, AttachedField>();
  #panel: HTMLElement | null = null;
  #wantsFocus = false;
  #region = 0;
  #messageCount = 0;
  #repeated = 0;
  #loading: Promise<void> | null = null;
  /** A pointer press is down. The press moved focus out, and the close waits for its end. */
  #pressed = false;
  #closeAfterPress = false;
  #pressTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #listeners = new AbortController();

  constructor(languages: KeyboardLanguages, env: KeyboardEnv = {}) {
    this.#languages = languages;
    if (typeof document !== 'undefined') {
      // Capture, so that a handler that stops the event cannot hide the start or end of a press.
      const on = { capture: true, signal: this.#listeners.signal };
      document.addEventListener(
        'pointerdown',
        (event) => {
          // Only the primary button of the primary pointer starts a click.
          if (event.isPrimary && event.button === 0) this.#pressStarted();
        },
        on,
      );
      document.addEventListener('pointerup', () => this.#pressReleased(), on);
      document.addEventListener('pointercancel', () => this.#pressEnded(), on);
      document.addEventListener('click', () => this.#pressEnded(), on);
      // No click follows these: a context menu, or a switch to another window.
      document.addEventListener('contextmenu', () => this.#pressEnded(), on);
      // Not in the capture phase: the blur of an element would pass there too.
      window.addEventListener('blur', () => this.#pressEnded(), { signal: this.#listeners.signal });
    }
    this.state = createKeyboardMode((env.settings ?? memorySettings)(), env.pointer, () =>
      this.#pointerChanged(),
    );
  }

  /** The main pointer is coarse. The panel has the hide key then, not the hide button. */
  get coarse(): boolean {
    return this.state.coarse;
  }

  /**
   * The `inputmode` of the field. `none` if the panel is its input method, so that the system
   * keyboard stays closed. Otherwise `text` (section 5.1).
   */
  inputmodeFor(field: KeyboardField): 'none' | 'text' {
    const choice = this.override?.field === field ? this.override.value : null;
    if (choice) return choice === 'panel' ? 'none' : 'text';
    return this.state.mode === 'auto' && this.coarse ? 'none' : 'text';
  }

  /** Should the panel show for the field now? The first table of section 5.1. */
  #shows(field: KeyboardField): boolean {
    const choice = this.override?.field === field ? this.override.value : null;
    if (choice) return choice === 'panel';
    if (this.collapsed || this.state.mode !== 'auto') return false;
    return this.coarse || !this.state.hidden;
  }

  #pointerChanged(): void {
    const field = this.target;
    if (!field || !this.state.loaded) return;
    this.open = this.#shows(field);
    const lang = this.#fields.get(field)?.options.lang;
    if (this.open && lang) void this.#load(lang);
  }

  attach(field: KeyboardField, attached: AttachedField): void {
    this.#fields.set(field, attached);
  }

  release(field: KeyboardField): void {
    this.#fields.delete(field);
    if (this.target !== field) return;
    const inPanel = this.#panel?.contains(document.activeElement) ?? false;
    this.close();
    if (!inPanel) return;
    // Focus must not fall to the body (section 7.2, item 10): hand it to the toggle, or to
    // the next attached field.
    const toggle = toggleOf(field);
    const next = toggle?.isConnected
      ? toggle
      : [...this.#fields.keys()].find((other) => other !== field && (other as Node).isConnected);
    (next as HTMLElement | undefined)?.focus();
  }

  /**
   * The field got focus: it is the target. The panel shows if the mode and the device ask for it
   * (section 5.1). The first decision waits for the settings, so the panel does not flash.
   */
  focus(field: KeyboardField, choice?: Override['value']): Promise<void> {
    const options = this.#fields.get(field)?.options;
    if (!options || !this.#languages[options.lang]) return Promise.resolve();
    if (this.target !== field) {
      this.target = field;
      // A choice that the person made for this field stays through its own focus change.
      if (this.override?.field !== field) this.override = null;
      this.collapsed = false;
      this.page = options.page ?? this.loaded?.language.layout.defaultPage ?? '';
      this.#clearMessage();
      this.#wantsFocus = false;
    }
    if (choice) {
      this.override = { field, value: choice };
      this.collapsed = false;
    }
    const decide = (): Promise<void> => {
      if (this.target !== field) return Promise.resolve();
      this.open = this.#shows(field);
      this.refresh();
      return this.open ? this.#load(options.lang) : Promise.resolve();
    };
    if (this.state.loaded) return decide();
    this.open = false;
    return this.state.ready.then(decide);
  }

  /**
   * Opens the panel for the field and moves focus to the tab stop of the panel. This is the
   * keyboard way in (Alt+Down and the toggle, section 7.6). It opens the panel in every mode.
   */
  focusPanel(field: KeyboardField): Promise<void> {
    const loading = this.focus(field, 'panel');
    // After `focus`, which resets the flag when the target changes.
    this.#wantsFocus = true;
    this.#focusTabStop();
    return loading;
  }

  /** Removes the document listeners and the timer. */
  destroy(): void {
    this.#listeners.abort();
    clearTimeout(this.#pressTimer);
  }

  /**
   * A pointer press on the toggle: this field switches between the panel and the system keyboard
   * for the current focus. It writes no setting. The blur and the new focus end an open IME
   * composition, and the system applies the new `inputmode` (section 5.1).
   */
  switchInput(field: KeyboardField): void {
    const attached = this.#fields.get(field);
    if (!attached) return;
    attached.composing = false;
    const toPanel = !(this.target === field && this.open);
    // Decides, and loads the language if the panel opens. The focus event decides again.
    void this.focus(field, toPanel ? 'panel' : 'system');
    field.inputMode = this.inputmodeFor(field);
    // The check on focus-leave must not close the panel during the blur.
    this.panelUpdating = true;
    try {
      if (document.activeElement === field) field.blur();
      field.focus();
    } finally {
      this.panelUpdating = false;
    }
  }

  /** A tap on the field brings back a panel that a physical key collapsed (decision Q14). */
  reveal(field: KeyboardField): void {
    if (this.target !== field || !this.collapsed) return;
    this.collapsed = false;
    void this.focus(field);
  }

  /** A physical key that types reached the field of a touch device (decision Q10). */
  collapseForKeys(field: KeyboardField): void {
    if (this.target !== field || !this.open || !this.coarse) return;
    this.collapsed = true;
    this.open = false;
    this.#clearMessage();
  }

  /** The person used Alt+Down: the visible hint is not needed any more. */
  noteShortcutUsed(): void {
    this.state.markHintSeen();
  }

  /**
   * Keeps the attributes of the field up to date: `inputmode`, and the reference to the visible
   * hint of the toggle (section 4.1, item 4). Returns the cleanup.
   */
  watch(field: KeyboardField): () => void {
    const stop = $effect.root(() => {
      $effect(() => {
        field.inputMode = this.inputmodeFor(field);
      });
      $effect(() => {
        const wanted = !this.coarse && this.state.loaded && !this.state.hintSeen;
        this.#describe(field, wanted);
      });
    });
    return () => {
      stop();
      field.removeAttribute('inputmode');
      this.#describe(field, false);
    };
  }

  /** Adds or removes the hint id in `aria-describedby`. Other ids stay. */
  #describe(field: KeyboardField, wanted: boolean): void {
    const id = hintOf(field)?.id;
    if (!id) return;
    const ids = (field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    const others = ids.filter((other) => other !== id);
    const next = wanted ? [...others, id] : others;
    if (next.length > 0) field.setAttribute('aria-describedby', next.join(' '));
    else field.removeAttribute('aria-describedby');
  }

  /** The hint can render after the field. The attachment calls this on focus. */
  describeHint(field: KeyboardField): void {
    this.#describe(field, !this.coarse && this.state.loaded && !this.state.hintSeen);
  }

  close(): void {
    this.#closeAfterPress = false;
    this.target = null;
    this.override = null;
    this.collapsed = false;
    this.open = false;
    this.#wantsFocus = false;
    this.#clearMessage();
  }

  /**
   * The touch hide key: closes the panel, and moves focus to the toggle of the field. With no
   * toggle, the field blurs, so that no system keyboard opens (section 5.1).
   */
  hideKey(): void {
    const field = this.target;
    this.close();
    const toggle = field && toggleOf(field);
    if (toggle instanceof HTMLElement) toggle.focus();
    else field?.blur();
  }

  /** Escape in the panel: focus goes back to the target field, and the panel stays open (7.2). */
  returnToField(): void {
    this.target?.focus();
  }

  /**
   * The hide button of the header (fine pointer): the panel collapses and the field stays the
   * target. Focus moves only if it was in the panel. The hidden state is saved: the next
   * focus on a fine pointer starts hidden.
   */
  collapse(): void {
    const field = this.target;
    if (!field) return;
    const inPanel = this.#panel?.contains(document.activeElement) ?? false;
    this.open = false;
    this.#wantsFocus = false;
    this.#clearMessage();
    this.state.setHidden(true);
    if (!inPanel) return;
    const toggle = toggleOf(field);
    if (toggle instanceof HTMLElement) toggle.focus();
    else field.blur();
  }

  /** The sign row hid under a focused sign key (section 7.3, item 7). */
  announceSignsHidden(name: string): void {
    this.#announce(name ? `${name}, ${text.signsHidden}` : text.signsHidden);
  }

  /** The focus-leave check of the field and of the panel root (section 4.1.1). */
  focusLeft(next: EventTarget | null): void {
    const field = this.target;
    if (!field || this.panelUpdating) return;
    if (next === null) {
      // The person went to another app or window. The browser gives the focus back.
      if (!document.hasFocus()) return;
    } else if (this.#keepsFocus(field, next)) {
      return;
    }
    if (this.#pressed) {
      // A press on a button outside the field moves focus before the click. Closing now would
      // release the page padding, and the page would move under the pointer: the mouseup would
      // land on another element and no click would come. Close when the press ends.
      this.#closeAfterPress = true;
      return;
    }
    this.close();
  }

  /** Focus on `next` keeps the target and the panel: the field, an attached field, the toggle, the panel. */
  #keepsFocus(field: KeyboardField, next: EventTarget): boolean {
    return (
      next === field ||
      this.#fields.has(next) ||
      !!toggleOf(field)?.contains(next as Node) ||
      !!this.#panel?.contains(next as Node)
    );
  }

  #pressStarted(): void {
    clearTimeout(this.#pressTimer);
    this.#pressed = true;
  }

  /** `pointerup`: for a touch tap, the click and the focus change can still come. */
  #pressReleased(): void {
    clearTimeout(this.#pressTimer);
    this.#pressTimer = setTimeout(() => this.#pressEnded(), PRESS_TAIL_MS);
  }

  /** The press is over (click, cancel, menu, blur or the tail). Run the close that it held back. */
  #pressEnded(): void {
    clearTimeout(this.#pressTimer);
    this.#pressed = false;
    if (!this.#closeAfterPress) return;
    this.#closeAfterPress = false;
    const field = this.target;
    if (field && !this.#keepsFocus(field, document.activeElement ?? document.body)) this.close();
  }

  /** Attachment of the panel root. */
  panelRoot = (panel: HTMLElement): (() => void) => {
    this.#panel = panel;
    this.#focusTabStop();
    return () => {
      if (this.#panel === panel) this.#panel = null;
    };
  };

  /**
   * Scrolls so that the caret line of a text area shows above the panel (section 5.3, rule 3).
   * Other fields are one line high: `scrollIntoView` shows them in full.
   */
  showCaretLine(field: Element): void {
    if (!this.open || !this.#panel || this.target !== field) return;
    if (!(field instanceof HTMLTextAreaElement)) return;
    showCaretLine(field, this.#panel.getBoundingClientRect().top);
  }

  /**
   * The caret moved with no key and no pointer, for example by a screen reader: its line shows.
   * A pointer press or a selection of text is the user's own move, and the page stays.
   */
  followCaret(field: KeyboardField): void {
    if (this.#pressed || field.selectionStart !== field.selectionEnd) return;
    this.showCaretLine(field);
  }

  /** Reads the context again, after a change of the text or of the caret. */
  refresh(): void {
    const field = this.target;
    if (!field || !this.loaded) return;
    const { text: value, start } = editState(field);
    const { composer, layout } = this.loaded.language;
    const before = value.slice(0, start);
    this.context = composer.context(before);
    this.#markUnavailable(field, before, composer, layout);
  }

  #markUnavailable(
    field: KeyboardField,
    before: string,
    composer: Composer,
    layout: KeyboardLayout,
  ): void {
    const locked = field.readOnly || field.disabled;
    // The sign row does not use the unavailable state (spec section 7.1, item 6).
    const keys = [...layout.pages.flatMap((page) => page.rows.flat()), ...layout.bottomRow];
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const ignored = new Set<string>();
    for (const key of keys) {
      if (key.role === 'hide' || key.role === 'page') continue;
      // Backspace and Enter are not composed. They answer with a message.
      const composed = key.output !== '\b' && key.output !== '\n';
      const unavailable = locked || (composed && !composer.accepts(before, key.output));
      if (unavailable) ignored.add(key.id);
    }
    const same =
      ignored.size === this.unavailable.size &&
      [...ignored].every((id) => this.unavailable.has(id));
    if (!same) this.unavailable = ignored;
  }

  /** One press of a panel key. `repeat` is a step of hold-to-repeat. */
  press(key: KeyDef, repeat = false): void {
    const field = this.target;
    const loaded = this.loaded;
    if (!field || !loaded || key.role === 'page' || key.role === 'hide') return;
    if (!repeat) {
      this.#repeated = 0;
      this.#clearMessage();
    }
    if (this.#fields.get(field)?.composing) return this.#say(text.finishWord);
    if (field.readOnly || field.disabled) return this.#say(text.notAvailable);
    if (key.output === '\b') return this.#backspace(field, loaded, repeat);
    if (key.output === '\n') return this.#enter(field, key);

    const { engine, language } = loaded;
    const state = editState(field);
    const edit = engine.applyKey(state, key.output, language.composer);
    if (!edit) return this.#say(text.notAvailable);
    // The composer can ignore a key that still deletes the selection.
    const accepted = language.composer.accepts(state.text.slice(0, state.start), key.output);
    const removed = state.text.slice(edit.from, edit.to);
    apply(field, edit);
    if (accepted) this.#announceKey(field, key);
    else this.#announce(this.#deletion(removed));
  }

  /** Hold-to-repeat stopped: say how many code points the repeat removed. */
  endRepeat(): void {
    if (this.#repeated > 0) this.#announce(text.deletedCharacters(this.#repeated));
    this.#repeated = 0;
  }

  /** Loads once. A load that failed starts again at the next call. */
  #load(lang: KeyboardTargetOptions['lang']): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.#loading ??= this.#import(lang).finally(() => (this.#loading = null));
    return this.#loading;
  }

  async #import(lang: KeyboardTargetOptions['lang']): Promise<void> {
    const loader = this.#languages[lang];
    if (!loader) return;
    this.loadError = '';
    try {
      // The engine loads here, so it is not in a chunk that only attaches a field.
      const [engine, language] = await Promise.all([
        import('@othertongue/lang-te/keyboard'),
        loader(),
      ]);
      this.loaded = { engine, language };
    } catch (error) {
      console.warn('keyboard: cannot load', error);
      this.loadError = text.loadFailed;
      // A later load must not move focus that the person no longer asks for.
      this.#wantsFocus = false;
      return;
    }
    this.page ||= this.loaded.language.layout.defaultPage;
    this.refresh();
  }

  #backspace(field: KeyboardField, { engine }: Loaded, repeat: boolean): void {
    const edit = engine.applyBackspace(editState(field));
    if (!edit) {
      if (!repeat) this.#say(text.nothingToDelete);
      return;
    }
    const removed = field.value.slice(edit.from, edit.to);
    apply(field, edit);
    if (repeat) this.#repeated += [...removed].length;
    else this.#announce(this.#deletion(removed));
  }

  #enter(field: KeyboardField, key: KeyDef): void {
    const onsubmit = this.#fields.get(field)?.options.onsubmit;
    if (onsubmit) {
      this.#announceKey(field, key);
      onsubmit();
    } else if (field instanceof HTMLTextAreaElement) {
      const { start, end } = editState(field);
      apply(field, { from: start, to: end, insert: '\n', caret: start + 1, replaces: end > start });
      this.#announceKey(field, key);
    } else if (field.form) {
      this.#announceKey(field, key);
      field.form.requestSubmit();
    } else {
      this.#say(text.notAvailable);
    }
  }

  /** "deleted ...", with the name of the key that types the removed code point. */
  #deletion(removed: string): string {
    const codePoints = [...removed];
    if (codePoints.length > 1) return text.deletedCharacters(codePoints.length);
    const language = this.loaded?.language;
    if (!language) return text.deletedCharacter;
    const { pages, optionalRows, bottomRow } = language.layout;
    const keys = [
      ...pages.flatMap((page) => page.rows.flat()),
      ...optionalRows.flatMap((row) => row.keys),
      ...bottomRow,
    ];
    // A vowel sign key outputs the vowel letter. The composer turns it into the sign after a
    // consonant, and the sign is what the field holds. The glyph of the key shows that sign.
    const key =
      keys.find((candidate) => candidate.output === removed) ??
      (removed &&
        keys.find((candidate) => candidate.role === 'sign' && candidate.glyph.endsWith(removed)));
    const name = key && language.keyName(key.nameId);
    return name ? text.deleted(name) : text.deletedCharacter;
  }

  #announceKey(field: KeyboardField, key: KeyDef): void {
    const name = this.loaded?.language.keyName(key.nameId);
    if (name && (this.announceInField || document.activeElement !== field)) this.#announce(name);
  }

  /** Writes to the region that was not used last, so that equal texts are both announced. */
  #announce(announcement: string): void {
    this.#region = 1 - this.#region;
    this.live = this.#region === 0 ? [announcement, ''] : ['', announcement];
  }

  /** Shows a message. An equal message needs an empty frame first, or it is not announced. */
  #say(message: string): void {
    this.#clearMessage();
    const count = this.#messageCount;
    requestAnimationFrame(() => {
      if (count === this.#messageCount) this.message = message;
    });
  }

  #clearMessage(): void {
    this.#messageCount += 1;
    this.message = '';
  }

  #focusTabStop(): void {
    const field = this.target;
    const stop = this.#panel?.querySelector<HTMLElement>('button:not([tabindex="-1"])');
    if (!this.#wantsFocus || !field || !stop) return;
    this.#wantsFocus = false;
    // Only if the person is still at the field or its toggle.
    const from = document.activeElement;
    if (from === field || toggleOf(field)?.contains(from)) stop.focus();
  }
}

// The settings store starts here, outside any effect, so that every effect tracks it.
export const keyboard = new KeyboardController(keyboardLanguages, { settings: getSettings });
