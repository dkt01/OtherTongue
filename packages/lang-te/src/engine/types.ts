/**
 * Types of the keyboard engine (keyboard spec sections 3.2 and 3.3).
 *
 * The engine is language-neutral and uses no DOM. A lint rule stops imports from outside
 * this folder, so the folder can move to its own package later. All offsets are UTF-16
 * code-unit offsets, the same as `selectionStart` in the DOM.
 */

/** Text field state. start === end means a caret with no selection. */
export interface EditState {
  text: string;
  start: number;
  end: number;
}

/** One change. It maps directly to HTMLInputElement.setRangeText(insert, from, to). */
export interface Edit {
  from: number;
  to: number;
  insert: string;
  caret: number;
  /** True if the edit removes text and also inserts text. */
  replaces: boolean;
}

/** Result of one key in context. deleteBefore counts code points before the caret. */
export interface Composition {
  deleteBefore: number;
  insert: string;
}

export interface Composer {
  /** null = the rules ignore this key here. `before` is the text before the caret. */
  compose(before: string, key: string): Composition | null;
  /** True if compose() would not return null. Drives the "unavailable" key state. */
  accepts(before: string, key: string): boolean;
  /** Name of the context that selects optional rows, for example "after-consonant". */
  context(before: string): string;
}

export interface KeyDef {
  /** Stable, ASCII, used as data-key-id in tests. */
  id: string;
  /** What the key sends to compose(): one character, or "\b" for backspace, "\n" for enter. */
  output: string;
  /** Visible label. */
  glyph: string;
  /** Key into the names table (spec section 8). */
  nameId: string;
  role: 'letter' | 'sign' | 'mark' | 'joiner' | 'space' | 'backspace' | 'enter' | 'hide' | 'page';
  /** Relative width, default 1. */
  width?: number;
}

export interface KeyboardPage {
  id: string;
  tabNameId: string;
  tabGlyph: string;
  rows: KeyDef[][];
}

export interface KeyboardLayout {
  /** BCP 47 language tag. */
  lang: string;
  /** Order = tab order. */
  pages: KeyboardPage[];
  defaultPage: string;
  /** Rows that are available only in the named contexts. */
  optionalRows: { context: string[]; keys: KeyDef[] }[];
  bottomRow: KeyDef[];
}
