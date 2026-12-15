/**
 * The keyboard controller (keyboard spec sections 4.2, 4.3 and 7.3). One exists for the app.
 * Features do not use it: they attach a field with `keyboardTarget`. The field is the only
 * source of the text. The controller holds no copy.
 */

import type { Edit, EditState, KeyDef } from '@othertongue/lang-te/keyboard';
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

  constructor(languages: KeyboardLanguages) {
    this.#languages = languages;
  }

  attach(field: KeyboardField, attached: AttachedField): void {
    this.#fields.set(field, attached);
  }

  release(field: KeyboardField): void {
    this.#fields.delete(field);
    if (this.target === field) this.close();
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
    this.context = this.loaded.language.composer.context(value.slice(0, start));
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
