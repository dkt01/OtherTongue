/**
 * The keyboard controller (keyboard spec sections 4.2, 4.3 and 7.3). One exists for the app.
 * Features do not use it: they attach a field with `keyboardTarget`. The field is the only
 * source of the text. The controller holds no copy.
 */

import type { Edit, EditState, KeyboardLayout, KeyDef } from '@othertongue/lang-te/keyboard';
import { keyboardText as text } from '../i18n/en';
import { keyboardLanguages, type KeyboardLanguage, type KeyboardLanguages } from './languages';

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

  readonly #languages: KeyboardLanguages;
  // Not reactive on purpose: nothing renders from it.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #fields = new Map<EventTarget, AttachedField>();
  #panel: HTMLElement | null = null;
  #wantsFocus = false;
  #region = 0;
  #messageCount = 0;
  #repeated = 0;
  #loading: Promise<void> | null = null;
  #lastName = '';

  constructor(languages: KeyboardLanguages) {
    this.#languages = languages;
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

  /** The field got focus: it is the target, and the panel shows. */
  focus(field: KeyboardField): Promise<void> {
    const options = this.#fields.get(field)?.options;
    if (!options || !this.#languages[options.lang]) return Promise.resolve();
    if (this.target !== field) {
      this.target = field;
      this.page = options.page ?? this.loaded?.language.layout.defaultPage ?? '';
      this.#clearMessage();
      this.#wantsFocus = false;
    }
    this.open = true;
    this.refresh();
    return this.#load(options.lang);
  }

  /** Opens the panel for the field and moves focus to the tab stop of the panel. */
  focusPanel(field: KeyboardField): Promise<void> {
    const loading = this.focus(field);
    this.#wantsFocus = true;
    this.#focusTabStop();
    return loading;
  }

  close(): void {
    this.target = null;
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

  /**
   * The hide button of the header (fine pointer): the panel collapses and the field stays the
   * target. Focus moves only if it was in the panel. Bead 6l7.12 keeps the hidden state.
   */
  collapse(): void {
    const field = this.target;
    if (!field) return;
    const inPanel = this.#panel?.contains(document.activeElement) ?? false;
    this.open = false;
    this.#wantsFocus = false;
    this.#clearMessage();
    if (!inPanel) return;
    const toggle = toggleOf(field);
    if (toggle instanceof HTMLElement) toggle.focus();
    else field.blur();
  }

  /** The sign row hid under a focused sign key (section 7.3, item 7). */
  announceSignsHidden(): void {
    this.#announce(this.#lastName ? `${this.#lastName}, ${text.signsHidden}` : text.signsHidden);
  }

  /** The focus-leave check of the field and of the panel root (section 4.1.1). */
  focusLeft(next: EventTarget | null): void {
    const field = this.target;
    if (!field || this.panelUpdating) return;
    if (next === null) {
      // The person went to another app or window. The browser gives the focus back.
      if (!document.hasFocus()) return;
    } else if (
      next === field ||
      this.#fields.has(next) ||
      toggleOf(field)?.contains(next as Node) ||
      this.#panel?.contains(next as Node)
    ) {
      return;
    }
    this.close();
  }

  /** Attachment of the panel root. */
  panelRoot = (panel: HTMLElement): (() => void) => {
    this.#panel = panel;
    this.#focusTabStop();
    return () => {
      if (this.#panel === panel) this.#panel = null;
    };
  };

  /** Reads the context again, after a change of the text or of the caret. */
  refresh(): void {
    const field = this.target;
    if (!field || !this.loaded) return;
    const { text: value, start } = editState(field);
    const { composer, layout } = this.loaded.language;
    const before = value.slice(0, start);
    this.context = composer.context(before);
    this.#markUnavailable(field, before, layout);
  }

  #markUnavailable(field: KeyboardField, before: string, layout: KeyboardLayout): void {
    const locked = field.readOnly || field.disabled;
    const keys = [
      ...layout.pages.flatMap((page) => page.rows.flat()),
      ...layout.optionalRows.flatMap((row) => row.keys),
      ...layout.bottomRow,
    ];
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const ignored = new Set<string>();
    for (const key of keys) {
      if (key.role === 'hide' || key.role === 'page') continue;
      // Backspace and Enter are not composed. They answer with a message.
      const composed = key.output !== '\b' && key.output !== '\n';
      const unavailable =
        locked || (composed && !this.loaded?.language.composer.accepts(before, key.output));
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
    const key = [
      ...pages.flatMap((page) => page.rows.flat()),
      ...optionalRows.flatMap((row) => row.keys),
      ...bottomRow,
    ].find((candidate) => candidate.output === removed);
    const name = key && language.keyName(key.nameId);
    return name ? text.deleted(name) : text.deletedCharacter;
  }

  #announceKey(field: KeyboardField, key: KeyDef): void {
    const name = this.loaded?.language.keyName(key.nameId);
    if (name) this.#lastName = name;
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

export const keyboard = new KeyboardController(keyboardLanguages);
