# Spec: Telugu on-screen keyboard v1

- **Status:** Proposed
- **Date:** 2026-12-05
- **Author:** architect-frontend
- **Bead:** OtherTongue-6l7.2 (parent epic OtherTongue-6l7, Phase 3)
- **Selected design:** [design/keyboard/](../../design/keyboard/README.md), approved by the human on 2026-12-05
- **Background:** [Spike 0003](../spikes/0003-keyboard.md), [Spike 0002 fonts](../spikes/0002-fonts.md), [ADR-0001](../adr/0001-technology-stack.md), [plan](../plan.md)

## 1. Goals

1. A learner with no Telugu keyboard on the device can type correct Telugu in the app.
2. The keyboard serves three Phase 3 features: typing quizzes, dictionary search and the digital-writing track.
3. The keyboard matches the selected design. The binding behaviour list in `design/keyboard/README.md` applies.
4. The keyboard works offline, on low-end phones, in light and dark themes, in both orientations, and from 320 px wide to desktop.
5. The keyboard meets WCAG 2.2 AA. A screen-reader user and a keyboard-only user can type Telugu with it.
6. The composition logic is pure, small and fully tested. A second language can add its own rules and layout without a change to the engine.

## 2. Non-goals (v1)

| Non-goal | Reason or later home |
|---|---|
| Replace the OS keyboard in other apps | The keyboard exists only inside Other Tongue. |
| Transliteration from a Latin physical keyboard (type `amma`, get అమ్మ) | Separate feature. Open question Q5. |
| Word suggestions (predictive row) | Needs a word list from content packs. Separate bead after v1 (spike 0003, question 2). |
| Telugu digits ౦-౯ and punctuation page | Separate bead after v1 (spike 0003, question 3). |
| Long-press variants | Not in the selected design. |
| Rare letters ఌ ౡ ౘ ౙ ౚ ఀ on the keys | Native speaker decides (Q-N1). The engine accepts them if they arrive from paste or a physical keyboard. |
| Key sounds and vibration | Not needed for v1. |
| Claim to copy the iOS layout | The iOS claims in spike 0003 are not verified. See section 14. |

## 3. Architecture

### 3.1 Parts and owners

| Part | Location | DOM? | Owns |
|---|---|---|---|
| Keyboard engine | `packages/keyboard-engine` (`@othertongue/keyboard-engine`) | No | Edit types, caret and selection splice, backspace, the `Composer` and `KeyboardLayout` interfaces |
| Telugu language module, keyboard entry | `packages/lang-te`, export `@othertongue/lang-te/keyboard` | No | Telugu composition rules, layout data (pages, sign row), key names, key availability |
| Telugu language module, text entry | `packages/lang-te`, export `@othertongue/lang-te/text` | No | Normalization, grapheme helpers, answer comparison, romanized matching |
| Keyboard controller | `apps/web/src/lib/keyboard/controller.svelte.ts` | Yes | Current target field, panel visibility, current page |
| Field attachment | `apps/web/src/lib/keyboard/keyboardTarget.ts` | Yes | Connects one native `<input>` or `<textarea>` to the controller |
| Keyboard dock | `apps/web/src/lib/keyboard/KeyboardDock.svelte` | Yes | Mount point in the app shell. Loads the panel on first need. |
| Keyboard panel | `apps/web/src/lib/keyboard/KeyboardPanel.svelte`, `Key.svelte` | Yes | Rendering, pointer and key events, hold-to-repeat |
| Keyboard mode setting | App settings store (Phase 2) | n/a | `auto`, `app` or `system`. The keyboard reads it. Only the hide toggle writes it. |

Rules:

1. The engine and the language module do not import the DOM, Svelte or Dexie. They run in Node with no browser globals except `Intl.Segmenter`.
2. The Svelte components contain no composition logic. They pass keys to the engine and apply the result.
3. Layout data is plain data (JSON-compatible). Functions that depend on context (sign-row visibility, key availability) live on the `Composer`.
4. The language module is the only place that knows Telugu. Phase 7 extracts a general language-module interface from it. Do not design that interface now.
5. Add `packages/*` to the root `workspaces` list.

### 3.2 Engine API (`@othertongue/keyboard-engine`)

All offsets are UTF-16 code-unit offsets, the same as `selectionStart` in the DOM.

```ts
/** Text field state. start === end means a caret with no selection. */
export interface EditState { text: string; start: number; end: number }

/** One change. It maps directly to HTMLInputElement.setRangeText(insert, from, to). */
export interface Edit { from: number; to: number; insert: string; caret: number }

/** Result of one key in context. deleteBefore counts code points before the caret. */
export interface Composition { deleteBefore: number; insert: string }

export interface Composer {
  /** null = the rules ignore this key here. `before` is the text before the caret. */
  compose(before: string, key: string): Composition | null;
  /** True if compose() would not return null. Drives the "unavailable" key state. */
  accepts(before: string, key: string): boolean;
  /** Name of the context that selects optional rows, for example "after-consonant". */
  context(before: string): string;
}

export function applyKey(s: EditState, key: string, c: Composer): Edit | null;
export function applyBackspace(s: EditState): Edit | null;
export function applyEdit(s: EditState, e: Edit): EditState;
```

Behaviour:

| Case | Result |
|---|---|
| Key, no selection | `before` = text before the caret. The composer decides. Text after the caret does not change. |
| Key, selection | Delete the selection first. Then compose with `before` = text before the selection start. One `Edit` covers both steps. |
| Key that the composer ignores, no selection | Return `null`. The field does not change. |
| Key that the composer ignores, with selection | Delete the selection only. |
| Backspace, no selection | Remove one code point before the caret. Never cut a surrogate pair. At offset 0, return `null`. |
| Backspace, selection | Delete the selection only. |

Note: backspace by code point is a deliberate decision from the selected design. It undoes one key press. It is not a general rule for text. All other text operations (diffs, highlights, counts, caret snapping, truncation) use grapheme clusters from `Intl.Segmenter`.

Note: the engine never splits a string by UTF-16 code unit. It converts between code points and offsets in one helper with tests.

### 3.3 Layout data (`@othertongue/lang-te/keyboard`)

```ts
export interface KeyDef {
  id: string;            // stable, ASCII, used as data-key-id in tests. Example: "te-ka", "te-sign-i"
  output: string;        // what the key sends to compose(): one character, or "\b" for backspace, "\n" for enter
  glyph: string;         // visible label. Example: "క", "◌ి"
  nameId: string;        // key into the names table (section 8)
  role: 'letter' | 'sign' | 'mark' | 'joiner' | 'space' | 'backspace' | 'enter' | 'hide' | 'page';
  width?: number;        // relative width, default 1
}
export interface KeyboardPage { id: string; tabNameId: string; tabGlyph: string; rows: KeyDef[][] }
export interface KeyboardLayout {
  lang: string;                    // BCP 47, "te"
  pages: KeyboardPage[];           // order = tab order
  defaultPage: string;             // "consonants"
  optionalRows: { context: string[]; keys: KeyDef[] }[]; // sign row: context ["after-consonant", "after-virama"]
  bottomRow: KeyDef[];
}
```

The content of `pages`, the sign row and their order must match `design/keyboard/README.md`, section "Binding behaviour". A unit test compares the layout with a fixture copied from `design/keyboard/index.html`.

### 3.4 Telugu composer

Port `design/keyboard/compose.mjs` to TypeScript. Keep every rule and every decision:

1. The rules table in spike 0003, section "Composition rules".
2. A sign after a sign adds the independent vowel.
3. A vowel after consonant + virama replaces the virama.
4. Virama, modifiers and joiners follow the guards in the table. Otherwise the composer returns `null`.
5. Context comes only from `before`. Text after the caret has no effect.

Composer output is NFC by construction. A property test checks this (section 12).

## 4. Component API

### 4.1 Field attachment

A feature attaches the keyboard to its own native field with a Svelte 5 attachment. The feature keeps its own `bind:value`.

```svelte
<input
  bind:value={answer}
  lang="te"
  enterkeyhint="done"
  autocomplete="off" autocapitalize="off" spellcheck="false"
  {@attach keyboardTarget({ lang: 'te', onsubmit: check })}
/>
```

```ts
export interface KeyboardTargetOptions {
  lang: 'te';                         // selects the language module
  onsubmit?: () => void;              // Enter key on the panel
  page?: string;                      // first page for this field. Default: layout.defaultPage
}
```

The attachment does these things:

1. It sets `inputmode="none"` when the effective mode is `app` (section 5). It removes it in other modes.
2. On `focus`, it makes the field the controller target and asks the dock to show the panel.
3. On `blur`, it clears the target after a short delay. A press on a panel key does not blur the field (pointer `preventDefault`, as in the prototype).
4. On destroy, it removes all listeners and clears the target if needed.

### 4.2 How a key reaches the field

1. The panel calls `controller.press(keyDef)`.
2. The controller reads `EditState` from the target (`value`, `selectionStart`, `selectionEnd`).
3. The controller calls `applyKey` or `applyBackspace`.
4. If the result is an `Edit`, the controller calls `el.setRangeText(insert, from, to)` and `el.setSelectionRange(caret, caret)`.
5. The controller dispatches `new InputEvent('input', { bubbles: true, inputType, data })`. `inputType` is `insertText` or `deleteContentBackward`. This updates `bind:value` in the feature.
6. If the key is Enter, the controller calls `onsubmit`. If there is no `onsubmit` and the target is in a `<form>`, it calls `form.requestSubmit()`.

The native field is the single source of truth for the text. The controller holds no copy.

### 4.3 Controller state

```ts
class KeyboardController {
  target = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
  open = $state(false);       // panel visible
  page = $state('consonants');
  context = $state('');       // composer.context(before); drives the sign row and unavailable keys
}
```

One controller exists for the app. The dock reads it. Features do not read or write it directly. They use only the attachment.

### 4.4 Events and callbacks

| Callback | Where | When |
|---|---|---|
| `onsubmit` | Attachment option | Enter key on the panel |
| native `input` | Field | Every accepted key and backspace |
| native `change` | Field | Not fired by panel keys. Features use `input` or `onsubmit`. |

The keyboard sends no telemetry and logs no typed text.

### 4.5 Enter label

The Enter key label follows the target's `enterkeyhint`: `done` shows a check mark, `search` shows a magnifier, `go` shows an arrow. Default: return arrow. The accessible name comes from the names table.

## 5. Physical keyboards, OS Telugu keyboards, and when to show the panel

### 5.1 Mode setting

| Setting value | Touch device (coarse pointer) | Device with fine pointer (desktop, laptop) |
|---|---|---|
| `auto` (default) | Panel shows on focus. Field has `inputmode="none"`. The OS keyboard stays closed. | Panel shows on focus, docked under the content. Field keeps normal input. Physical keys work. A hide button collapses the panel. The hidden state persists. |
| `app` | Same as `auto`. | Same as `auto`, but the panel does not remember a hidden state. |
| `system` | Panel does not show. Field has `inputmode="text"` and `lang="te"`. The user's OS keyboard (for example a Telugu keyboard) opens. | Panel does not show. |

Each field with an attachment also shows a small toggle button ("Telugu keyboard"). It opens or closes the panel for that field in any mode. This gives a `system` user a quick way to type one letter that the OS keyboard lacks.

Detection: use `matchMedia('(pointer: coarse)')` and listen for changes. Do not use the user-agent string.

### 5.2 Coexistence rules

1. Physical keys go to the field through normal browser input. The keyboard does not listen to `keydown` on the field in v1.
2. If the user types Latin letters on a physical keyboard, the field takes them. The romanized-answer path handles them (section 6.3).
3. OS Telugu keyboards (IMEs) use composition events. While `event.isComposing` is true, the controller ignores panel keys. It does not change the field value.
4. Never rewrite the field value while the user types. Do not normalize on `input`. A rewrite moves the caret and breaks IME composition. Normalize at the consumer boundary only (section 6).
5. Paste goes into the field normally. The keyboard does not filter paste.
6. If the target field has `readonly` or `disabled`, the panel shows all keys as unavailable.

### 5.3 Panel placement

1. The dock is fixed to the bottom of the viewport. It uses `env(safe-area-inset-bottom)`.
2. When the panel opens, the dock adds bottom padding to the scroll container equal to the panel height. Then it scrolls the target field into view. The focused field must not be hidden (WCAG 2.4.11).
3. In landscape on a short screen, the panel uses at most 50% of the viewport height. Key height shrinks to the minimum in section 8.4, then the rows stay at that size.
4. On desktop, the panel has a maximum width of 720 px and is centred, as in the prototype.

## 6. Input normalization and answer comparison

### 6.1 Normalization (`@othertongue/lang-te/text`)

`normalizeTelugu(s: string): string` applies these steps in this order:

1. Unicode NFC. Example: U+0C46 U+0C56 becomes U+0C48 (ై).
2. Remove U+200C (ZWNJ) and U+200D (ZWJ). They change the glyph shape, not the word. This step is a proposal until the native speaker answers Q-N5.
3. Replace each run of white space with one U+0020. Trim both ends.
4. Remove trailing `.`, `?`, `!`, `,` and U+0964 / U+0965 (danda marks).

The function is pure and idempotent. A property test checks `normalizeTelugu(normalizeTelugu(x)) === normalizeTelugu(x)`.

Use the same function for dictionary search queries and for typed quiz answers. Do not use it to change text that the user sees in the field.

### 6.2 Comparing a Telugu answer

```ts
export type AnswerResult =
  | { kind: 'exact' }
  | { kind: 'variant'; matched: string }              // matched a listed accepted form
  | { kind: 'near'; expected: string; diff: ClusterDiff[] } // one grapheme cluster wrong, missing or extra
  | { kind: 'wrong'; expected: string; diff: ClusterDiff[] }
  | { kind: 'wrong-script' };                          // Latin answer where script is required

export function compareAnswer(input: string, expected: string, accepted: string[], opts: { allowRomanized: boolean; romanizations: string[] }): AnswerResult;
```

Rules:

1. Normalize the input, the expected form and each accepted form with `normalizeTelugu`.
2. Equal to the expected form: `exact`.
3. Equal to an accepted form: `variant`. Accepted forms come from the lexeme data (`forms[]` and a future `accepted_spellings[]`). Normalization does not invent variants. Example: అంటే and అన్టే are two spellings. Only the content can say both are correct.
4. Grapheme-cluster edit distance of 1 to the expected form: `near`. The quiz decides the score for `near` (Q3).
5. Otherwise: `wrong`.
6. `diff` is by grapheme cluster. The UI highlights whole clusters, never code units.

### 6.3 Romanized answers (separate path)

1. If the normalized input contains Latin letters and no Telugu letters, use the romanized path.
2. If `allowRomanized` is false, return `wrong-script`. The quiz tells the learner to use Telugu script.
3. If `allowRomanized` is true, normalize the input and each listed romanization with `normalizeLatin`: NFKD, remove combining marks, lowercase, remove spaces, hyphens and apostrophes.
4. Compare with `romanization_iso15919` and every `romanization_casual[]` value of the lexeme. A match returns `variant`.
5. Do not transliterate Latin to Telugu in v1. Only listed romanizations count.
6. If the input mixes Telugu and Latin letters, return `wrong`.

Each quiz type sets `allowRomanized`. Proposal (Q2): typing quizzes in the digital-writing track require script. Recall quizzes in the early Core track allow romanized answers.

## 7. Accessibility (WCAG 2.2 AA)

### 7.1 Structure

1. The panel is a `<section>` with `aria-label` "Telugu keyboard" (from the UI message catalog). Do not use `role="application"`.
2. Each key is a `<button type="button">`. The visible glyph is in a `<span lang="te" aria-hidden="true">`.
3. Each key has an accessible name from the names table (section 8). Example: క has the name "ka". The ి sign key has the name "vowel sign i".
4. The tabs are a `role="tablist"` with two `role="tab"` buttons. Each tab has `aria-selected`.
5. Keys that the composer does not accept in the current context get `aria-disabled="true"` and a dimmed style. They stay focusable. A press on them does nothing.
6. The text field has `lang="te"`. The field label comes from the feature.

### 7.2 Focus and keyboard operation

1. A pointer press on a key calls `preventDefault` on `pointerdown`. Focus stays in the field. The caret stays in place.
2. The panel is one tab stop. Inside it, arrow keys move focus between keys (roving `tabindex`). Home and End go to the start and end of a row.
3. Enter or Space on a focused key presses it. The text goes to the last target field.
4. Escape moves focus back to the target field.
5. Focus is always visible: a 2 px outline with 3:1 contrast against the key and the panel.
6. When the panel closes, focus does not move unless it was in the panel. Then it goes back to the target field.

### 7.3 Announcements

1. When focus is in the field, screen readers announce the field value change themselves. The panel adds nothing.
2. When focus is on a panel key, a visually hidden `aria-live="polite"` region announces the name of the accepted key. Example: "vowel sign i".
3. When the sign row shows or hides, do not announce it. The keys stay in the same place (7.4, item 1).
4. If the composer ignores a key, announce "not available here" once.

### 7.4 Visual and motion

1. The sign-row slot always keeps the height of one key row. Keys do not move under the finger.
2. Key glyphs have 4.5:1 contrast against the key in both themes. The prototype's dark-theme sign colour (#4d9bff on #4a4a4e, about 3.1:1) fails this. Fix it.
3. Support `prefers-contrast: more`: key borders with 3:1 contrast against the panel.
4. Support `forced-colors: active`: keys use `ButtonFace`, `ButtonText` and `ButtonBorder`. The pressed key uses `Highlight`.
5. If `prefers-reduced-motion: reduce` is set, show no press animation and no panel slide. Hold-to-repeat still works.
6. The panel works at 200% text zoom with no loss of keys.
7. No function needs a long press. Hold-to-repeat on backspace is a shortcut. Single presses do the same job (WCAG 2.5.1).

### 7.5 Touch targets

| Item | Minimum | Target |
|---|---|---|
| Key height, portrait | 40 CSS px | 46 CSS px (prototype) |
| Key height, short landscape | 32 CSS px | 36 CSS px |
| Key width at 320 px viewport, 7 keys | 24 CSS px (WCAG 2.5.8) | about 39 CSS px |
| Gap between keys | 4 CSS px | 5 CSS px |

## 8. Labels and i18n

### 8.1 Three kinds of label

| Kind | Example | Owner | Language |
|---|---|---|---|
| Key glyph | క, ◌ి | Layout data in `lang-te` | Telugu. Element has `lang="te"`. |
| Key name (accessible name) | "ka", "vowel sign i", "virama" | Names table in `lang-te`, one table for each UI language | UI language. v1 has English only. |
| UI text | "Telugu keyboard", "Vowels", "Consonants", "Space", "Backspace", "Hide keyboard", "not available here" | App message catalog in `apps/web` | UI language |

### 8.2 Names table

1. English names use a simple romanization that an English screen-reader voice can say. Example: ఖ is "kha", ఙ is "nga", ం is "anusvara (sunna)".
2. Each name has an optional Telugu name with `lang="te"`. Example: virama is "pollu" (్ = పొల్లు). A user setting "Key names: English / Telugu" selects one. Default: English.
3. If the setting is Telugu, the button gets `lang="te"` and an `aria-label` in Telugu. This needs a test with VoiceOver and TalkBack (bead KB-13).
4. All names are draft until the native speaker verifies them (factory rule 7). The table has a `verification` field for each name.

### 8.3 Fonts

1. Key glyphs and the field use the self-hosted Noto Sans Telugu stack from spike 0002: `"Noto Sans Telugu", "Nirmala UI", "Gautami", sans-serif`.
2. The font subset must include U+25CC (dotted circle), U+200C and U+200D. If the dotted circle comes from another font, the vowel sign does not attach to it.
3. Set `line-height` 1.8 or more for Telugu text in the field (spike 0002).

## 9. Performance budget

| Item | Budget | Check |
|---|---|---|
| Keyboard chunk (panel, keys, engine, `lang-te/keyboard`, names), JS gzip | 10 KiB | CI, `scripts/check-bundle-size.mjs` |
| Keyboard chunk CSS gzip | 3 KiB | CI |
| Code added to the initial app shell (controller, dock, attachment) | 2 KiB JS gzip | Existing initial budget (60 KiB JS) |
| `lang-te/text` (normalization, comparison) | 3 KiB JS gzip, in the route chunk that uses it | CI |
| First panel open, chunk in the precache, 4x CPU throttle | 150 ms from focus to visible panel | Playwright trace (bead KB-11) |
| Key press to updated field, 4x CPU throttle | 16 ms (one frame) | Playwright trace |
| Memory | No per-key DOM rebuild. Only the sign row and the unavailable states change with context. | Code review |

Rules:

1. The dock loads the panel with a dynamic `import()`. Nothing in the initial shell imports the panel, the engine or the layout.
2. A route that has a keyboard field calls `preloadKeyboard()` when the browser is idle.
3. Render the layout once for each page. Use keyed `{#each}` blocks. Change classes and attributes on context change. Do not rebuild the key tree on each key.
4. Add no runtime dependency for the keyboard. A new dependency needs an architect review.

## 10. Offline

1. Workbox precaches the keyboard chunk with the app shell (`globPatterns` already includes `**/*.js`). The keyboard works on the first offline start after install.
2. A CI check confirms that the keyboard chunk is in the precache manifest (bead KB-10).
3. The keyboard makes no network request.
4. The keyboard stores no typed text. Features store answers through their own events in the append-only log.
5. The mode setting and the key-name setting live in the app settings store. They work offline.

## 11. State ownership summary

| State | Owner | Persisted? |
|---|---|---|
| Field text, caret, selection | Native field element (feature binds `value`) | No (the feature decides) |
| Target field, panel open, current page, context | Keyboard controller | No |
| Mode (`auto` / `app` / `system`), panel hidden on desktop, key-name language | App settings store | Yes |
| Layout, rules, names | `lang-te` (static code) | Shipped in the app build |

## 12. Testing

### 12.1 Unit tests (Vitest, in each package)

1. Port all 10 tests from `design/keyboard/compose.test.mjs`.
2. One table-driven test for each row of the composition rules table.
3. Caret in the middle of text, selection replace, selection with an ignored key, backspace with a selection, backspace at offset 0.
4. Surrogate pairs: the engine never cuts one.
5. Layout fixture test: pages, rows and sign row match `design/keyboard/`.
6. Every `KeyDef.nameId` has a name in the English table.
7. `normalizeTelugu`, `normalizeLatin` and `compareAnswer`: one test for each rule in section 6.

### 12.2 Property tests (fast-check, new dev dependency)

| Property | Statement |
|---|---|
| Key round trip from text | For each word in the seed corpus and for random well-formed syllable strings: `pressAll(keysFor(w)) === NFC(w)`. `keysFor` is a test helper that turns text into key presses. |
| Backspace undoes a plain insert | If a key inserts one code point and deletes none, one backspace returns the state before the key. |
| Backspace to empty | For any key sequence, backspace `n` times (n = code points) gives `""`. It never throws. |
| NFC output | For any key sequence, the result equals its own NFC form. |
| Well-formed output | For any sequence of layout keys, no vowel sign, virama or modifier follows a space, the start, or a joiner. |
| Caret independence | Keys at a caret in the middle give `composed(before) + after`. |
| Normalization idempotent | `normalizeTelugu` and `normalizeLatin` are idempotent. |
| Comparison symmetry | `compareAnswer(x, x, ...)` is `exact` for every normalized `x`. |

### 12.3 End-to-end tests (Playwright)

Depends on the Playwright, offline and axe harness (OtherTongue-uei.2).

1. Desktop Chromium: click keys, type a seed word, check the field value and caret.
2. Touch emulation (Pixel-class Chromium with `hasTouch`, iPhone-class WebKit): tap keys. Check `inputmode="none"` in `auto` mode. Check that the field keeps focus.
3. Physical keyboard: type Latin text into the field. Check that the panel does not change it.
4. IME: dispatch `compositionstart` / `compositionend` and `page.keyboard.insertText`. Check that panel keys do nothing during composition.
5. Keyboard only: Tab into the panel, move with arrows, press Enter on keys, press Escape. Check the field value and focus.
6. Offline: install the service worker, go offline, reload, open a keyboard field. The panel loads.
7. axe: no violations with the panel open, in light, dark, `forced-colors` and `prefers-contrast: more`.
8. Reduced motion: emulate it. No animation runs.
9. Sign row: type a consonant, check that the sign row shows and that the key positions of the page rows did not move.
10. Screenshots of the panel in light and dark, phone and desktop, for the Review Packet.

The tests use a playground page at `/#/dev/keyboard`. It exists only in builds with `VITE_PLAYGROUND=1` (the e2e build). Production builds do not include it.

### 12.4 Manual device tests

See bead KB-14. Real iPhone (Safari, installed PWA) and a low-end Android phone (Chrome). Include VoiceOver and TalkBack.

## 13. Open questions

### For the human

| ID | Question | Proposal |
|---|---|---|
| Q1 | On desktop in `auto` mode, does the panel show by default on a Telugu field? | Yes. The user can hide it. The hidden state persists. |
| Q2 | Which quiz types accept romanized answers? | Digital-writing typing quizzes: script only. Early Core recall quizzes: romanized allowed. |
| Q3 | How does a `near` answer (one cluster wrong) score? | Counts as wrong for spaced repetition. The UI shows the diff and says "almost". |
| Q4 | Digits page and word suggestions: v1 or later? | Later. One bead each after v1. |
| Q5 | Latin-to-Telugu transliteration on a physical keyboard: v1 or later? | Later. It needs romanization rules from Phase 1. |
| Q6 | Visible labels on function keys (space, enter, hide): English words or icons? | Icons, with English accessible names. |
| Q7 | Who checks the keyboard on a real iPhone, and when? | The human, during bead KB-14, before Gate G3. |
| Q8 | Accept fast-check as a dev dependency? | Yes. It is test-only and has no runtime cost. |

### For the native speaker

| ID | Question |
|---|---|
| Q-N1 | Do learners need ఌ ౡ ౘ ౙ ౚ ఀ on the keys? Is ఱ still taught? |
| Q-N2 | Check the English and Telugu names of every key (for example పొల్లు for virama, సున్నా for anusvara). |
| Q-N3 | Is the key order on each page the order learners know (వర్ణమాల)? |
| Q-N4 | If a learner leaves out ఁ (candrabindu), is the answer still correct? If yes, list it as an accepted form in the content, or add a normalization rule. |
| Q-N5 | Is it correct to treat a word with ZWNJ (visible virama) and the same word with a conjunct as the same answer? |

## 14. Unverified items

1. Spike 0003 modelled the layout on the iOS Telugu keyboard from memory. No one has checked the sign row, long-press variants or backspace on an iPhone. The approved design stands on its own. Do not call it "the iOS layout" in code, docs or UI until bead KB-14 confirms it.
2. `inputmode="none"` hides the OS keyboard on current iOS Safari and Android Chrome. This is not checked on a device. If it fails on a platform, bead KB-14 records it, and the architect proposes a fix.
3. ZWJ and ZWNJ rendering in Noto Sans Telugu on Android, iOS and desktop is not checked.
4. Screen-reader voice switching for a button with `lang="te"` is not checked.

## 15. Proposed beads

Each bead fits in one PR. "Spec" means this spec merged. IDs (KB-n) are local to this list. The `pm` agent makes the real beads with dependencies.

### KB-1: Keyboard engine package

- **Area:** builder-web
- **Description:** Add `packages/keyboard-engine` with the types and functions in section 3.2. Add `packages/*` to the root workspaces. Add Vitest and the lint and type checks for the package to CI.
- **Acceptance criteria:**
  - `applyKey`, `applyBackspace` and `applyEdit` match the behaviour table in section 3.2.
  - Unit tests cover caret, selection, ignored keys, offset 0 and surrogate pairs.
  - The package has no DOM types in its `tsconfig` `lib`.
  - `npm test`, `npm run check` and `npm run lint` pass in CI.
- **Depends on:** Spec

### KB-2: Telugu composer and layout data

- **Area:** builder-web
- **Description:** Add `packages/lang-te` with the `./keyboard` export. Port `design/keyboard/compose.mjs` to a TypeScript `Composer`. Add the layout data and the English names table (draft).
- **Acceptance criteria:**
  - All 10 tests from `design/keyboard/compose.test.mjs` pass in Vitest.
  - One table-driven test exists for each row of the composition rules table.
  - The layout fixture test matches `design/keyboard/` (pages, rows, sign row, order).
  - Every key has an English name. Each name has `verification: "draft"`.
- **Depends on:** KB-1

### KB-3: Property tests for composition

- **Area:** qa
- **Description:** Add fast-check (after the human answers Q8). Add the composition properties in section 12.2 and the `keysFor` helper. Run them over the seed corpus words.
- **Acceptance criteria:**
  - All composition properties in section 12.2 run in CI with a fixed seed and at least 1000 runs each.
  - A failing property prints the shrunk key sequence.
  - The round-trip property passes for every Telugu word in the seed corpus.
- **Depends on:** KB-2

### KB-4: Telugu normalization and answer comparison

- **Area:** builder-web
- **Description:** Add the `./text` export to `packages/lang-te`: `normalizeTelugu`, `normalizeLatin`, grapheme helpers, cluster diff and `compareAnswer` (section 6).
- **Acceptance criteria:**
  - One unit test exists for each rule in sections 6.1, 6.2 and 6.3.
  - Idempotence and comparison-symmetry properties pass (uses fast-check from KB-3).
  - Diffs use grapheme clusters. A test with a conjunct (మ్ము) proves it.
  - The export size is 3 KiB gzip or less.
- **Depends on:** KB-2, KB-3

### KB-5: Keyboard controller, field attachment and dock

- **Area:** builder-web
- **Description:** Add the controller, the `keyboardTarget` attachment and `KeyboardDock.svelte` (sections 4 and 5.3). The dock loads a stub panel with a dynamic import. Add the `/#/dev/keyboard` playground behind `VITE_PLAYGROUND`.
- **Acceptance criteria:**
  - A test field with `bind:value` updates when the controller applies an edit.
  - The caret is at `edit.caret` after each edit.
  - The panel module is not in the initial chunk (check the Vite manifest).
  - The shell grows by 2 KiB JS gzip or less.
  - Panel keys do nothing while `isComposing` is true (unit test with a fake event).
- **Depends on:** KB-1

### KB-6: Keyboard panel UI

- **Area:** builder-web
- **Description:** Build `KeyboardPanel.svelte` and `Key.svelte` from the layout data. Include tabs, the sign row with a fixed-height slot, the bottom row (space, backspace, Enter, hide on touch), hold-to-repeat and light and dark themes.
- **Acceptance criteria:**
  - The panel matches the binding behaviour list in `design/keyboard/README.md`.
  - Keys do not move when the sign row shows or hides (component test measures positions).
  - Unavailable keys get `aria-disabled="true"`.
  - Key glyphs use the Noto Sans Telugu stack and `lang="te"`.
  - Screenshots in light and dark, phone and desktop, are in the PR.
- **Depends on:** KB-2, KB-5

### KB-7: Keyboard accessibility

- **Area:** builder-web
- **Description:** Add the items in section 7: accessible names from the names table, roving focus, Escape, the live region, `forced-colors`, `prefers-contrast: more`, reduced motion and the contrast fixes.
- **Acceptance criteria:**
  - Each item in sections 7.1 to 7.5 has a test or a checked line in the PR.
  - axe reports no violations on the playground page with the panel open.
  - Glyph contrast is 4.5:1 or more in both themes (test reads computed colours).
  - Focus outline contrast is 3:1 or more.
- **Depends on:** KB-6

### KB-8: Keyboard mode setting and show/hide logic

- **Area:** builder-web
- **Description:** Add the `auto`, `app` and `system` modes, coarse-pointer detection, `inputmode` switching, the per-field toggle button and the persisted hidden state (section 5.1). Add the key-name language setting (section 8.2).
- **Acceptance criteria:**
  - Each cell of the table in section 5.1 has a test.
  - The setting works offline and survives a reload.
  - A change of pointer type (for example a tablet with a keyboard attached) updates the mode without a reload.
- **Depends on:** KB-5, Phase 2 settings store (no bead yet; `pm` makes one if needed)

### KB-9: Font subset check for keyboard glyphs

- **Area:** builder-web
- **Description:** Check that the self-hosted Noto Sans Telugu subset contains U+25CC, U+200C and U+200D. Add a CI check that reads the font file's character map.
- **Acceptance criteria:**
  - CI fails if one of the three code points is missing from the subset.
  - A screenshot shows ◌ి, ◌ు and ◌ై rendered with the sign on the dotted circle.
- **Depends on:** Font self-hosting bead (no bead yet; `pm` makes one from spike 0002)

### KB-10: Bundle and precache budgets for the keyboard chunk

- **Area:** builder-web
- **Description:** Extend `scripts/check-bundle-size.mjs` with named budgets for lazy chunks (section 9). Check that the keyboard chunk is in the Workbox precache manifest.
- **Acceptance criteria:**
  - CI fails if the keyboard chunk is more than 10 KiB JS gzip or 3 KiB CSS gzip.
  - CI fails if the keyboard chunk is missing from the precache manifest.
  - The script prints the size of each named chunk.
- **Depends on:** KB-6

### KB-11: End-to-end tests for the keyboard

- **Area:** qa
- **Description:** Write the Playwright tests in section 12.3 against the playground page. Record the performance traces in section 9.
- **Acceptance criteria:**
  - All 10 test groups in section 12.3 run in CI on Chromium and WebKit.
  - The first-open and key-press timings meet section 9 at 4x CPU throttle.
  - The tests pass offline after the service worker installs.
- **Depends on:** KB-7, KB-8, KB-10, OtherTongue-uei.2

### KB-12: Native-speaker review of keys and comparison rules

- **Area:** linguist
- **Description:** Prepare a review sheet for questions Q-N1 to Q-N5 and for every key name. Send it in the weekly native-review batch. Apply the answers to the layout data and names table in a follow-up PR.
- **Acceptance criteria:**
  - The sheet lists every key with its glyph, English name and Telugu name.
  - The native speaker answers Q-N1 to Q-N5. The answers are recorded in this spec.
  - Verified names have `verification: "native-verified"`. Only the native speaker's answer sets this value.
- **Depends on:** KB-2

### KB-13: Screen-reader check of key names

- **Area:** qa
- **Description:** Test the key names with NVDA (Windows), VoiceOver (macOS and iOS) and TalkBack (Android), in English and Telugu name modes. Record the results.
- **Acceptance criteria:**
  - A results table lists each screen reader, mode and result.
  - Every failure has a follow-up bead.
- **Depends on:** KB-7, KB-12

### KB-14: Device verification on iPhone and Android

- **Area:** qa (needs the human with an iPhone; label `human`)
- **Description:** Test the keyboard on a real iPhone (Safari and installed PWA) and a low-end Android phone. Check the unverified items in section 14. Compare with the iOS Telugu keyboard.
- **Acceptance criteria:**
  - Each item in section 14 is marked confirmed or refuted, with the device and OS version.
  - Spike 0003 and this spec are updated with the results.
  - Every failure has a follow-up bead.
- **Depends on:** KB-11

### Dependencies for features that use the keyboard

The typing-quiz, dictionary-search and digital-writing beads depend on KB-4 and KB-8. They attach the keyboard with `keyboardTarget` and compare answers with `compareAnswer`. They are not part of this list.
