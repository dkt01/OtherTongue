# Spec: Telugu on-screen keyboard v1

- **Status:** Proposed
- **Date:** 2026-12-05
- **Author:** architect-frontend
- **Bead:** OtherTongue-6l7.2 (parent epic OtherTongue-6l7, Phase 3)
- **Selected design:** [design/keyboard/](../../design/keyboard/README.md), approved by the human on 2026-12-05
- **Background:** [Spike 0003](../spikes/0003-keyboard.md), [Spike 0002 fonts](../spikes/0002-fonts.md), [ADR-0001](../adr/0001-technology-stack.md), [plan](../plan.md)
- **Review:** skeptic rounds 1 and 2 and accessibility review 1 on PR #13. This version includes the fixes.

## 0. What the approval covers

The approved prototype has no real text field. Its output is a `div`, and the text is a JavaScript variable (`design/keyboard/index.html:31`). The approval covers:

- the layout, the pages and the sign row,
- the look in light and dark themes,
- the composition rules and the backspace behaviour.

The approval does **not** cover the caret, selections, `setRangeText`, `inputmode="none"`, focus in a real `<input>`, or coexistence with OS keyboards. This spec designs those parts. Bead KB-0 checks the riskiest of them on real phones before any production UI work starts.

The sign row keeps the approved auto-hide (human decision on Q17, 2026-12-05). When the row hides while a sign key has focus, focus moves to a defined key (section 7.2, item 11).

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
| An `app` mode that always shows the panel, also on desktop | Later. v1 has `auto` and `system` only (section 5.1). |
| A setting for Telugu key names for screen readers | Later. It doubles the screen-reader test matrix. v1 has English names only (section 8.2). |
| A separate engine package | Later, when a second language exists. v1 keeps the engine as an internal module of `lang-te` (section 3.1). |
| Settings for switch and tremor users: activate on release, repeat delay, row scanning | Later bead KB-16. v1 has fixed timings and activates on press. |
| A visible romanized preview of the field text | Later bead KB-17. It is optional and off by default. |
| Claim to copy the iOS layout | The iOS claims in spike 0003 are not verified. See section 14. |

## 3. Architecture

### 3.1 Parts and owners

| Part | Location | DOM? | Owns |
|---|---|---|---|
| Keyboard engine (internal module) | `packages/lang-te/src/engine/` | No | Edit types, caret and selection splice, backspace, the `Composer` and `KeyboardLayout` interfaces |
| Telugu keyboard entry | `packages/lang-te`, export `@othertongue/lang-te/keyboard` | No | Telugu composition rules, layout data (pages, sign row), key names, key availability. It also re-exports the engine API (`applyKey`, `applyBackspace`, `applyEdit` and the types). `apps/web` imports the engine only through this export. |
| Telugu text entry | `packages/lang-te`, export `@othertongue/lang-te/text` | No | Normalization, akshara segmenter, answer comparison, romanized matching |
| Keyboard controller | `apps/web/src/lib/keyboard/controller.svelte.ts` | Yes | Current target field, panel visibility, current page, context |
| Field attachment | `apps/web/src/lib/keyboard/keyboardTarget.ts` | Yes | Connects one native `<input>` or `<textarea>` to the controller. Registers the field and its toggle as one field group. |
| Per-field toggle | `apps/web/src/lib/keyboard/KeyboardToggle.svelte` | Yes | The toggle button after each field and, on fine-pointer devices, the visible Alt+Down hint (section 7.6) |
| Keyboard dock | `apps/web/src/lib/keyboard/KeyboardDock.svelte` | Yes | Mount point in the app shell. Loads the panel on first need. The dock and `keyboardTarget` load the panel with a dynamic `import()`. Owns the two announcement live regions. They are in the DOM from app start (section 7.3). |
| Keyboard panel | `apps/web/src/lib/keyboard/KeyboardPanel.svelte`, `Key.svelte` | Yes | Rendering, pointer and key events, hold-to-repeat, the visible message line |
| UI message catalog | `apps/web/src/lib/i18n/` (made in KB-5a if it does not exist) | No | UI text (section 8.1) |
| Keyboard mode setting | App settings store (prerequisite P-1) | n/a | `auto` or `system`, and the desktop hidden state. The keyboard reads the mode. The "Telugu keyboard" choice in Settings writes the mode. The desktop hide button writes the hidden state. The Alt+Down hint flag is written once, on the first Alt+Down. The per-field toggle writes nothing persistent. |

Rules:

1. `lang-te` does not import the DOM, Svelte or Dexie. It runs in Node with no browser globals.
2. The engine module (`src/engine/`) does not import any Telugu code. A lint rule (`no-restricted-imports`) enforces this. Then the engine can move to its own package later with no rewrite.
3. The Svelte components contain no composition logic. They pass keys to the engine and apply the result.
4. Layout data is plain data (JSON-compatible). Functions that depend on context (sign-row availability, key availability) live on the `Composer`.
5. `lang-te` is the only place that knows Telugu. Phase 7 extracts a general language-module interface from it. Do not design that interface now.
6. Add `packages/*` to the root `workspaces` list.

### 3.2 Engine API (`lang-te/src/engine/`)

All offsets are UTF-16 code-unit offsets, the same as `selectionStart` in the DOM.

```ts
/** Text field state. start === end means a caret with no selection. */
export interface EditState { text: string; start: number; end: number }

/** One change. It maps directly to HTMLInputElement.setRangeText(insert, from, to). */
export interface Edit { from: number; to: number; insert: string; caret: number; replaces: boolean }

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

`replaces` is true if the edit removes text (a selection or `deleteBefore > 0`) and also inserts text.

Behaviour:

| Case | Result |
|---|---|
| Key, no selection | `before` = text before the caret. The composer decides. Text after the caret does not change. |
| Key, selection | Delete the selection first. Then compose with `before` = text before the selection start. One `Edit` covers both steps. |
| Key that the composer ignores, no selection | Return `null`. The field does not change. |
| Key that the composer ignores, with selection | Delete the selection only. |
| Backspace, no selection | Remove one code point before the caret. Never cut a surrogate pair. At offset 0, return `null`. |
| Backspace, selection | Delete the selection only. |

Note: backspace by code point is a deliberate decision from the selected design. It undoes one key press. It is not a general rule for text. Comparison and diffs use the akshara segmenter (section 6.2). Other display operations use grapheme clusters.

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
  optionalRows: { context: string[]; keys: KeyDef[] }[]; // sign row: available in context ["after-consonant", "after-virama"]. Hidden in other contexts (section 7.2, item 11).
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

1. It sets `inputmode="none"` when the panel is the input method for this field (section 5.1). Otherwise it sets `inputmode="text"`.
2. On `focusin`, it makes the field the controller target and asks the dock to show the panel. If another field was the target, this is a handover: the panel stays open.
3. It registers the field group: the field and its per-field toggle (`KeyboardToggle.svelte`, section 7.6). The feature puts the toggle directly after the field in DOM order. The attachment finds it through a `data-keyboard-toggle` attribute.
4. On fine-pointer devices, it sets `aria-describedby` on the field to the visible Alt+Down hint of the toggle (section 7.6). After the user uses Alt+Down once, it removes the reference. The settings store keeps this "hint seen" flag. The flag is per device: all users of a device share it. On coarse-pointer devices, the field has no hint reference. The toggle is the way into the panel there.
5. It sets `aria-keyshortcuts="Alt+ArrowDown"` on the field. On Alt+ArrowDown in the field, it opens the panel if needed and moves focus to the panel's roving tab stop (section 7.2). This is the keyboard way from the field into the panel. The toggle is a second way (section 7.6). Escape in the panel goes back (section 7.2).
   - Note: on macOS, Option+Down (Alt+Down) is a native caret command in text fields. In a single-line `<input>` it moves the caret to the end. In a `<textarea>` it moves the caret to the end of the paragraph. In an attached field, the keyboard takes this shortcut. The user still has Cmd+Down and Cmd+Right for the same caret moves in an `<input>`, and Ctrl+E for the end of the line in a `<textarea>`. The toggle (Tab, then Enter) is the second way into the panel on every platform. On macOS, the visible hint says "Option+Down: Telugu keys". VoiceOver commands use Ctrl+Option, so they do not conflict. KB-13b checks this.
6. On `focusout` of the field, it runs the focus-leave check (section 4.1.1). It also sets `isComposing` to false.
7. A pointer press anywhere on the panel does not move focus. This includes keys, the gaps between keys and the panel padding. The panel root calls `preventDefault` on `pointerdown` and on `mousedown`. KB-0 checks this on iOS Safari and on desktop browsers (Q12).
8. It listens to `compositionstart` and `compositionend` and keeps an `isComposing` flag for the field.
9. It listens to `input` on the field and to `selectionchange` (Q13 decides document or element). On each, it tells the controller to recompute `context`. Then a caret move by tap, arrow key or paste updates the sign-row state and the unavailable keys.
10. On destroy, it removes all listeners and clears the target if needed.

#### 4.1.1 Focus-leave check

The field and the panel root both run the same check on `focusout`. The check itself uses no timer. The only timer is the tail of a touch press (last row of the table).

| `relatedTarget` (new focus) | Result |
|---|---|
| In the same field group (field or its toggle) | Keep the target. Keep the panel. |
| In the panel | Keep the target. Keep the panel. |
| Another attached field | Handover. The new field's `focusin` sets the target. The panel stays open. |
| Anything else, or `null` while `document.hasFocus()` is true | Clear the target. Close the panel. |
| Any value while the controller flag `panelUpdating` is set | Keep the target. Keep the panel. The panel's own re-render (the sign row hides, section 7.2, item 11) caused the blur. |
| Any value that the rows above would close on, while a pointer press is down (a primary-button `pointerdown` with no end yet) | Keep the target. Keep the panel. Check again when the press ends: on `click`, `pointercancel`, `contextmenu`, window `blur`, or 300 ms after `pointerup`. Close if focus is then outside the field, the other attached fields, the toggle and the panel. Reason: a press on a button outside the field moves focus before the click. If the panel closed then, the page would lose its bottom padding and move under the pointer, the `mouseup` would land on another element and the button would get no click. A mouse sends the click in the same task as `pointerup`. A touch tap sends it later, so the 300 ms tail waits for it. |
| `null` while `document.hasFocus()` is false (the user switched app or window) | Keep the target. When the window gets focus again, the browser restores focus and the check runs again on the next `focusout`. |

Tests (KB-5a):

1. Focus the field. Press Alt+Down. Focus is on a panel key. Press Enter. The field value changes.
2. Focus a panel key. Press Tab out of the panel to a non-field button. The target clears and the panel closes.
3. Focus a panel key. Move focus to a second attached field. The target is the second field. The panel stays open.
4. Focus field A. Tab to the toggle. The target and the panel stay.
5. Focus field A. Click field B. The panel stays open and the target is B.
6. Focus the field. Tap a gap between two keys. Tap the panel padding. After each tap, the field has focus and the panel is open.
7. Focus the field. Tab to the toggle. Press Enter. Focus is on the first key of the panel. Press Enter. The field value changes.
8. Focus the ి sign key after క. Press Enter. The sign row hides. The target stays set and the panel stays open.
9. (Unit) A primary-button `pointerdown`, then focus leaves the field: the target and the panel stay. They close on `click`, on `pointercancel`, on `contextmenu`, on window `blur`, and 300 ms after `pointerup` with no click. They stay if focus is then in the field, the toggle or the panel. A secondary button or a non-primary pointer starts no press. After `destroy()`, the listeners and the timer are gone.
10. (E2E) The panel is open and the field has focus. One press on a button below the field, with the mouse and with touch, activates the button once. Then the panel is closed and the page padding is released.

### 4.2 How a key reaches the field

1. The panel calls `controller.press(keyDef)` from one of two events:
   - `pointerdown` on a key, with `preventDefault`. This is the path for touch, pen and mouse. Exception: a touch or pen press on a key in a scrolling key area presses the key on `pointerup`. It does so only while the pointer is still on the key. A `pointercancel` or `pointerleave` event before that stops the press. A key that leaves the DOM under a finger also stops its press. Then a drag that scrolls the key area types nothing. Each finger has its own press, and the presses keep their order.
     - A press is finished when its finger lifts on the key. It is dropped when it stops.
     - A press types when it is finished and every press before it is finished or dropped. A press that is still down holds back the later finished presses.
     - A key that types on `pointerdown` (Space, Backspace) joins the line as a finished press while an earlier press waits. It types after that press, and Backspace does not repeat then. Without a waiting press, it types at once.
     - A second finger on the key area does not type the first one. The click rules below apply from the `pointerdown`. The hide key presses on `click` only.
   - `click` on a key. This is the path for Enter and Space on a focused key and for assistive technology that sends only `click`. The rules for `click` are below.
   - Click rules. The panel keeps one flag (the id of the key that got the last `pointerdown`), one "down" state, and the time of the last `pointerup`.
     1. `pointerdown` on a key sets the flag to that key. It sets the "down" state.
     2. `pointerup` clears the "down" state and records the time. It does not clear the flag.
     3. `pointerleave` on the flagged key clears the flag only while the "down" state is set. Then a drag off the key does not leave a stale flag.
        - Note: for touch and pen, browsers fire `pointerup`, `pointerout` and `pointerleave` on release, before the click. Because `pointerup` already cleared the "down" state, this `pointerleave` does not clear the flag. Then a tap does not type twice.
     4. `pointercancel` always clears the flag and the "down" state.
     5. A `click` with `event.detail === 0` always presses the key. Enter and Space send this value in all engines.
     6. A `click` on the flagged key within 1000 ms after the last `pointerup` does nothing. It is the click that follows the pointer press. The flag clears.
     7. A `click` with `event.detail > 0` on a key other than the flagged key, within 300 ms after the last `pointerup`, does nothing. If the press left its key, the flag is clear and the click presses the key (rule 8). A press can move a sticky key under the finger, and the click goes to it. The flag clears.
     8. Any other `click` presses the key. Example: a TalkBack double-tap that sends no `pointerdown`.
     9. The hide key acts on `click` only, so its `pointerdown` does not set the flag or the "down" state. The panel records the press. The next `click` on the hide key presses it, and rules 6 and 7 do not apply. A `pointerdown` on another key or a `pointercancel` removes the record. Reason: a sign key can leave the DOM before its click. Then the flag stays on that key, and rule 7 would ignore the click of the hide key.
   - Tests: one mouse click inserts exactly one character. One Enter on a focused key inserts exactly one character. Press a key with the mouse, drag off the key, release, then press Enter on the focused key: Enter inserts exactly one character. With touch emulation, one tap on a letter key and one tap on a sign key each insert exactly one character.
2. If the field `isComposing` flag is true, the controller does not change the field. It shows "Finish the word in your system keyboard first" in the message line (section 7.3). The message line has `role="status"`, so screen readers announce it. Keys never fail silently.
3. The controller reads `EditState` from the target (`value`, `selectionStart`, `selectionEnd`).
4. The controller calls `applyKey` or `applyBackspace`.
5. If the result is an `Edit`, the controller calls `el.setRangeText(insert, from, to)` and `el.setSelectionRange(caret, caret)`.
6. The controller dispatches `new InputEvent('input', { bubbles: true, inputType, data })`. This updates `bind:value` in the feature.
   - `inputType` is `insertText` for a plain insert.
   - `inputType` is `insertReplacementText` if `edit.replaces` is true.
   - `inputType` is `deleteContentBackward` for backspace.
7. Enter key:
   - If `onsubmit` is set, the controller calls it.
   - If there is no `onsubmit` and the target is a `<textarea>`, the controller inserts `\n`.
   - If there is no `onsubmit` and the target is an `<input>` in a `<form>`, the controller calls `form.requestSubmit()`.
   - If there is no `onsubmit` and the target is an `<input>` outside a `<form>`, the key shows "not available here" (section 7.3, item 5).

The native field is the single source of truth for the text. The controller holds no copy.

Undo: `setRangeText` does not add to the browser undo stack. Ctrl+Z after panel keys does not restore the earlier text. v1 accepts this. The panel backspace undoes one key press. Do not use `document.execCommand('insertText')`. It is deprecated, and its undo and event behaviour differs between engines.

### 4.3 Controller state

```ts
class KeyboardController {
  target = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
  open = $state(false);       // panel visible
  page = $state('consonants');
  context = $state('');       // composer.context(before); drives the sign-row state and unavailable keys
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

### 5.1 Mode setting and show/hide

| Setting value | Touch device (coarse pointer) | Device with fine pointer (desktop, laptop) |
|---|---|---|
| `auto` (default) | Panel shows on focus. Field has `inputmode="none"`. The OS keyboard stays closed. | Panel shows on focus, docked under the content. Field keeps `inputmode="text"`. Physical keys work. A hide button collapses the panel. The hidden state persists. |
| `system` | Panel does not show. Field has `inputmode="text"` and `lang="te"`. The user's OS keyboard (for example a Telugu keyboard) opens. | Panel does not show. |

| Control | Where | What it does |
|---|---|---|
| Hide key (touch) | Bottom row of the panel, touch devices only | Closes the panel. Moves focus to the field's toggle. The field loses focus, so no OS keyboard opens. Nothing is left with a dead field and no keyboard. A new tap on the field or the toggle opens the panel again. |
| Hide button (fine pointer) | Panel header | Collapses the panel. The hidden state persists. If the user pressed it with a pointer, focus stays in the field and physical keys still work. If the user activated it from the keyboard or with assistive technology (focus was on the button), focus moves to the field's toggle. |
| Per-field toggle "Telugu keys" | A button directly after each attached field, in both modes. It is part of the field group (section 4.1.1). Section 7.6 gives its accessibility spec. | Pointer press: switches this field, for the current focus only, between the panel and the OS keyboard. Keyboard or assistive-technology activation: opens the panel if needed and moves focus to the panel (section 7.6). It writes no setting. The next focus of the field uses the mode setting again. Steps in one pointer handler: set `isComposing` to false; set `inputmode`; blur the field; focus it again. The handler sets a controller flag so the focus-leave check does not close the panel during the blur. This ends any open IME composition, and the OS applies the new `inputmode`. KB-0 checks that the refocus opens or closes the OS keyboard on iOS and Android. |

Detection: use `matchMedia('(pointer: coarse)')` and listen for changes. Do not use the user-agent string.

Physical keyboard on a touch device (for example an iPad with a Magic Keyboard): `(pointer: coarse)` can stay true. Decision (Q10): if a physical `keydown` that types a character reaches the field while the panel is open on a coarse-pointer device, collapse the panel for this focus. The per-field toggle brings it back. If the user then detaches the keyboard while the field keeps focus, the panel stays collapsed until the next tap on the field or the toggle (Q14).

Detail of the Q10 decision. Only these keys collapse the panel:

- The `keydown` target is the field, not the panel.
- `event.key` is one character (one code point), or the key starts an IME composition.
- Ctrl, Alt and Meta are not pressed.

These keys never collapse the panel: Tab, Shift+Tab, the arrow keys, Home, End, Page Up, Page Down, Alt+Down, Escape, Enter, Space or Enter on a focused panel key, Backspace, Delete, function keys and modifier keys alone. A key pressed while focus is in the panel never collapses it.

### 5.2 Coexistence rules

1. Physical keys go to the field through normal browser input. The keyboard does not change physical key input in v1.
2. If the user types Latin letters on a physical keyboard, the field takes them. The romanized-answer path handles them (section 6.4).
3. OS Telugu keyboards (IMEs) use composition events. While a composition is open, panel keys do not change the field. Section 4.2, step 2 gives the message.
4. Never rewrite the field value while the user types. Do not normalize on `input`. A rewrite moves the caret and breaks IME composition. Normalize at the consumer boundary only (section 6).
5. Paste goes into the field normally. The keyboard does not filter paste.
6. If the target field has `readonly` or `disabled`, the panel shows all keys as unavailable.

### 5.3 Panel placement

1. The dock is fixed to the bottom of the viewport. It uses `env(safe-area-inset-bottom)`.
2. When the panel opens, the dock adds bottom padding to the scroll container equal to the panel height. Then it scrolls the target field into view. The focused field must not be hidden (WCAG 2.4.11).
3. Height cap, in all orientations and at all zoom levels: 50% of `visualViewport.height` (H), minus the bottom safe-area inset. Listen to the `resize` event of `visualViewport`.
   - Note: re-evaluate on device in KB-0 and KB-14 (human decision 2026-12-05).
   - While the panel is open, the dock sets a class on the app shell that makes a sticky app header `position: static`. Then a tall header at 400% zoom scrolls away and cannot cover the field. When the panel closes, the header is sticky again.
   - If the panel is taller than the cap, key heights shrink first, down to the minimum in section 7.5.
   - If the panel is still taller than the cap, the key area scrolls vertically inside the panel. The header row (page buttons, message line, hide button) and the bottom row stay fixed. The sign-row slot is sticky at the top of the scroll area. It is sticky only while the sign row shows and one more slot height of keys, plus one gap, shows below it. Otherwise the slot keeps its height and scrolls with the keys. When there is no room and the sign row is hidden, the key area opens scrolled to the first key row. It scrolls there again when the sign row hides, but only while the area is scrolled less than one slot height plus one gap from the top. A user who scrolled further down stays on that row. When the sign row shows and there is no room, the key area scrolls to the top, so that the sign row is in view. No such scroll runs while a finger is down on a key. It runs after the last finger lifts.
   - When a key gets keyboard focus in the scroll area, scroll it into view (`block: 'nearest'`).
   - The page keeps the other 50% of H. Rule 2 scrolls the field into view above the panel. If the field is taller than that space (for example a 3-line `<textarea>` on a short screen), the dock scrolls the field so that the line with the caret is visible above the panel. The field is never fully hidden (WCAG 2.4.11).
   - KB-6 builds this rule, because it depends on the key rows.
4. On desktop, the panel has a maximum width of 720 px and is centred, as in the prototype.

## 6. Input normalization and answer comparison

### 6.1 Normalization (`@othertongue/lang-te/text`)

`normalizeTelugu(s: string, opts?: { foldDigits?: boolean }): string` applies these steps in this order. `foldDigits` defaults to `true`.

1. Unicode NFC. Example: U+0C46 U+0C56 becomes U+0C48 (ై).
2. Remove U+200C (ZWNJ) and U+200D (ZWJ). They change the glyph shape, not the word. The native speaker confirmed this step (Q-N5, 2026-12-05).
3. Remove invisible format characters: U+200B (zero width space), U+FEFF (byte order mark), U+200E and U+200F (direction marks), U+00AD (soft hyphen). Some OS keyboards and paste sources add them. They are never part of a word.
4. Replace each run of white space with one U+0020. Trim both ends.
5. Remove trailing `.`, `?`, `!`, `,` and U+0964 / U+0965 (danda marks).
6. Digits (Q16): if `foldDigits` is `true`, replace each Telugu digit ౦-౯ (U+0C66 to U+0C6F) with the ASCII digit 0-9 of the same value. If `foldDigits` is `false`, skip this step. Then Telugu and ASCII digits compare as equal, unless the quiz tests Telugu numerals (section 6.3, rule 1).

The function is pure and idempotent. A property test checks `normalizeTelugu(normalizeTelugu(x)) === normalizeTelugu(x)`.

Use the same function for dictionary search queries and for typed quiz answers. Do not use it to change text that the user sees in the field.

### 6.2 Akshara segmenter

`aksharas(s: string): string[]` splits Telugu text into aksharas (written syllables). It is a small rule-based function in `lang-te/text`. It does **not** use `Intl.Segmenter`.

Reason: browsers with Unicode data older than 15.1 split a conjunct such as `మ్ము` into two grapheme clusters (spike 0003). Then one answer gets a different score on two devices. The own segmenter gives the same result on every engine.

Rules (applied to NFC text):

1. A base starts a new segment. A base is a consonant, an independent vowel, or any code point that is not a combining mark (space, Latin letter, digit, punctuation).
2. Consonant + virama + consonant stays in one segment (a conjunct). Consonant + virama + ZWJ + consonant also stays in one segment.
3. Consonant + virama + ZWNJ ends the segment after the ZWNJ. The next consonant starts a new segment.
4. Every combining mark (General Category Mn or Mc: vowel signs, virama, ం ః ఁ, U+0C55, U+0C56, nukta U+0C3C) attaches to the segment before it. This applies after an independent vowel too.
5. A ZWJ or ZWNJ that does not follow a virama attaches to the segment before it.
6. A combining mark or joiner at the start of the string is one segment by itself.

Fixed test arrays (KB-4). The tests do not call `Intl.Segmenter` and do not depend on the ICU version of the runtime.

| Input | Expected `aksharas()` |
|---|---|
| `తమ్ముడు` | `["త", "మ్ము", "డు"]` |
| `క్ష` | `["క్ష"]` |
| `స్త్రీ` | `["స్త్రీ"]` |
| `క్‍ష` (ZWJ) | `["క్‍ష"]` |
| `క్‌ష` (ZWNJ) | `["క్‌", "ష"]` |
| `ఇష్టం` | `["ఇ", "ష్టం"]` |
| `అి` (vowel sign after independent vowel) | `["అి"]` |
| `ఆః` | `["ఆః"]` |
| `ిక` (mark at start) | `["ి", "క"]` |
| `నా కు` | `["నా", " ", "కు"]` |
| `amma` | `["a", "m", "m", "a"]` |

### 6.3 Comparing a Telugu answer

```ts
export type AnswerResult =
  | { kind: 'exact' }
  | { kind: 'variant'; matched: string; otherForms?: string[] } // matched a listed accepted form; otherForms is set on a romanized match that is not the main form (section 6.4, rule 7)
  | { kind: 'ambiguous'; siblings: string[]; inTarget: boolean } // romanized input is in the accept set of another lexeme in the pool (section 6.4, rule 8); not correct
  | { kind: 'near'; expected: string; diff: AksharaDiff[] } // one akshara wrong, missing or extra
  | { kind: 'wrong'; expected: string; diff: AksharaDiff[] }
  | { kind: 'wrong-script' };                           // Latin answer where script is required

export function compareAnswer(input: string, expected: string, accepted: string[], opts: { allowRomanized: boolean; romanizations: string[]; iso?: string; otherAcceptSets?: { id: string; romanizations: string[] }[]; requireTeluguDigits?: boolean }): AnswerResult;
```

Rules:

1. Normalize the input, the expected form and each accepted form with `normalizeTelugu`. If `opts.requireTeluguDigits` is `true`, call it with `foldDigits: false`. Only a quiz that tests Telugu numerals sets this flag (Q16). Then an ASCII digit does not match a Telugu digit. The default is `false`.
2. Equal to the expected form: `exact`.
3. Equal to an accepted form: `variant`. Accepted forms come from the lexeme data (`forms[]` and a future `accepted_spellings[]`). Normalization does not invent variants. Example: అంటే and అన్టే are two spellings. Only the content can say both are correct.
4. If the expected form has 3 or more aksharas, and the akshara edit distance is 1: `near`. Short answers (1 or 2 aksharas) are never `near`. One wrong akshara in a short word is a different word. The quiz decides the score for `near` (Q3).
5. Otherwise: `wrong`.
6. `diff` is by akshara. The UI highlights whole aksharas, never code units.
7. The diff does not rely on colour (WCAG 1.4.1). Each changed akshara also has a shape cue: wrong and extra aksharas have a line through them, missing aksharas show in a dashed box. The UI also gives a text form of the diff. Example: "Expected తమ్ముడు. Akshara 2: you typed మ్మ, expected మ్ము." Screen readers read the text form. The Telugu parts have `lang="te"`.
8. Test (KB-4): the same word typed with the panel and typed with an OS Telugu keyboard gives `exact`. The OS strings are a fixture with known differences: decomposed ై (U+0C46 U+0C56), an added ZWJ or ZWNJ, and an added U+200B. If the answer to Q-N5 keeps ZWJ and ZWNJ, remove the joiner cases from the fixture.
9. Digit tests (KB-4, Q16), with an expected form that has Telugu digits (for example ౧౨):
   - The ASCII answer `12` gives `exact`. A mixed answer `౧2` gives `exact`.
   - With `requireTeluguDigits: true`, the answer `12` does not give `exact` or `variant`. The mixed answer `౧2` does not give `exact` or `variant`. The answer `౧౨` gives `exact`.

### 6.4 Romanized answers (separate path)

1. If the normalized input contains Latin letters and no Telugu letters, use the romanized path.
2. If `allowRomanized` is false, return `wrong-script`. The quiz tells the learner to use Telugu script.
3. If `allowRomanized` is true, normalize the input and each listed romanization with `normalizeLatin`: NFKD, remove combining marks, lowercase, remove spaces, hyphens and apostrophes.
4. Compare with `romanization_iso15919` and every `romanization_casual[]` value of the lexeme that is not search-only. The caller builds `opts.romanizations` as the casual list in the stored order, so the first item is the main form. The caller passes the ISO form separately as `opts.iso`. The caller never passes a search-only form. A match returns `variant`.
5. Do not transliterate Latin to Telugu in v1. Only listed romanizations count (design A, decided 2026-12-06). The ISO form is also accepted because it is stored data. This rule is for answers. A search key lets dictionary search also find near spellings ([romanization.md](romanization.md) section 4.6).
6. If the input mixes Telugu and Latin letters, return `wrong`.
7. Display (human decision 2026-12-06). The main display form is the first item of `romanization_casual[]`. The UI shows this form by default, not the ISO form. The UI may show the ISO form on request.
   - `matched` is the listed form that the input normalized to. If no listed form matches and the ISO form does, `matched` is the ISO form.
   - If the input matches the main form, `otherForms` is not set.
   - If the input matches any other form (a listed alternative, or the ISO form), return `variant` with `otherForms` set. `otherForms` has the main form first, then the other listed forms. It does not have the typed form. It does not have a search-only form (romanization.md section 5, rule 2).
   - Example 1, a listed alternative: for తమ్ముడు the list is `thammudu`, `tammudu`. The learner types `tammudu`. `matched` is `tammudu` and `otherForms` is `["thammudu"]`. The UI shows `thammudu` as the main form.
   - Example 2, the ISO form typed in full: for గొంతు the list is `gontu`, `gonthu`. The learner types `goṁtu`. No listed form matches, so `matched` is `goṁtu` and `otherForms` is `["gontu", "gonthu"]`. This counts as a non-main match. The typed `goṁtu` normalizes to `gomtu`, not `gontu`, so only the ISO form matches.
   - The UI shows the other forms in the feedback message.
   - If a romanized answer matches only a short or colloquial form, or a word in `accepts`, the quiz returns `variant` with `alternate` set, and `otherForms` has all the listed forms of the target, main form first.
8. Forms of one lexeme never conflict with each other. A form in the accept set of another lexeme in the quiz pool is not correct (romanization.md section 4.1). The quiz passes the accept sets of the other lexemes in the pool as `otherAcceptSets`. If the input matches any of them, return `ambiguous`. `siblings` has the ids of the matching lexemes. `inTarget` is true if the input also matches the target's own set (a true collision). The UI shows a hint, not `wrong`. The pool is the set of lexemes in the current quiz session (human decision, 2026-12-06, bead OtherTongue-4nt). A refresher quiz is its own session. Refresher quizzes are not designed yet. The pool does not include wrong options that the quiz shows. Script answers skip the pool check.
   - Scoring: the quiz does not score `ambiguous` as correct or wrong. The streak and the spaced-repetition schedule do not change. The learner answers again.
   - If `inTarget` is true, the quiz says that the answer fits more than one word. If `inTarget` is false, the quiz says that the spelling is another word (`siblings`). In both cases the quiz shows the Telugu target word.
   - After two `ambiguous` answers for one presentation of an item, the quiz shows the answer. The item counts as "hint used": it is scheduled again soon, like a wrong answer, and the streak does not change. The human accepted the two-answer limit. The "hint used" effect is an agent detail for the human to check.
   - True collision: if the pool has పదం and పాదం, `padam` typed for పదం matches the sets of both words. The result is `ambiguous` with `inTarget` true. The learner types `paadam` for పాదం, or the Telugu word.
   - Exception: in a [retype after a miss](lessons.md#retype-after-a-miss), the right answer is in view. Then `ambiguous` with `inTarget` true counts as right.

Each quiz type sets `allowRomanized`. Decision (Q2): typing quizzes in the digital-writing track require script. Recall quizzes in the Core track allow casual romanized answers (curriculum.md A8, H2).

## 7. Accessibility (WCAG 2.2 AA)

### 7.1 Structure

1. The panel is a `<section>` with `aria-label` "Telugu keyboard" (from the UI message catalog). A named `<section>` is a region landmark, so screen-reader users can jump to it. It has an `id` for the toggle's `aria-controls`. Do not use `role="application"`.
2. Each key is a `<button type="button">`.
3. The accessible name of a character key is the English name, then the visible glyph (WCAG 2.5.3, Label in Name). Example: క has the name "ka క". The ి sign key has the name "vowel sign i ి". Markup: `<span class="visually-hidden">ka </span><span lang="te">క</span>`. On sign keys, the dotted circle U+25CC is in its own `aria-hidden="true"` span, so it is not in the name. A speech-input user can say the glyph ("tap క") or the English name.
4. Function keys with an icon (space, backspace, Enter, hide) have an English name only. They show no text, so 2.5.3 does not apply.
5. If no Telugu voice is installed, the screen reader still reads the English part first. For the glyph, it then reads the Unicode name (for example "Telugu letter ka"), a placeholder word, or nothing. The key stays usable, because the English part comes first. KB-13a records the result for NVDA and TalkBack.
6. Unavailable keys. If the composer does not accept a key in the current context, the key gets `aria-disabled="true"` and the unavailable style (7.4, item 4). The key stays in the DOM and stays focusable. A press on it does nothing except the message in 7.3, item 5. Example: the virama key at the start of the field. The sign row does not use this state. It hides as in the approved design (7.2, item 11).
7. The sign row is a `role="group"` with `aria-label` "Vowel signs". It shows only when the character before the caret is a consonant or a virama (binding behaviour, Q17).
8. Page buttons. The vowels and consonants page buttons are `<button>` elements with `aria-pressed`. Do not use `role="tablist"`. Tab semantics expect the arrow keys to move between the tabs only, but here the arrow keys move in the whole key grid (7.2, item 4). The selected page button has a cue that is different from focus (7.4, item 6).
9. Message line. The panel header has one message line. It is a container with a fixed height, so keys do not move when a message shows. The message wraps to at most two lines inside the header. Its only child is a `<span role="status">`. The span is in the DOM, empty, from the time the panel mounts. It shows visible text. The container itself has no live-region role.
10. The text field has `lang="te"`. The field label comes from the feature.

### 7.2 Focus and keyboard operation

1. A pointer press anywhere on the panel does not move focus. The panel root calls `preventDefault` on `pointerdown` and `mousedown` (section 4.1, item 7). Focus stays in the field. The caret stays in place.
2. The panel is one tab stop (roving `tabindex`). The first time focus goes into the panel, the tab stop is the first character key of the current page (క on the consonants page, అ on the vowels page). After that, the tab stop is the last focused key.
3. There are two ways from the field into the panel: Alt+ArrowDown in the field (section 4.1, item 5) and the toggle (section 7.6). The panel is rendered in the app shell, so normal Tab order from the field does not reach it.
4. The arrow keys move focus in a grid. The grid rows, from top to bottom: the header row (page buttons, then the desktop hide button), the sign row (one or two rows, section 7.5, only while it shows), the page rows, the bottom row. While the sign row is hidden, Up and Down skip its slot.
   - Left and Right move to the previous or next key in the same row. They stop at the ends of the row. They do not wrap.
   - Up and Down move to the key in the row above or below whose horizontal centre is nearest to the centre of the current key. If two keys are equally near, use the left key. They stop at the top row and the bottom row.
   - Home and End move to the first and last key of the row. Ctrl+Home and Ctrl+End move to the first and last key of the panel.
   - Unavailable keys are part of the grid. The arrow keys stop on them.
   - The grid uses the rendered positions (`getBoundingClientRect`), so it follows the one-row or two-row sign layout.
5. Enter or Space on a focused key presses it. The text goes to the target field. The target stays set while focus is in the panel (section 4.1.1).
6. Enter or Space on a page button selects that page. Focus stays on the page button.
7. Escape moves focus back to the target field. The panel stays open.
8. A key that the user presses while focus is in the panel never collapses or closes the panel. The only exceptions are the hide key and the hide button (section 5.1).
9. Focus is always visible: a 2 px outline with a 2 px offset. It has 3:1 contrast against the key and against the panel (colours in 7.4).
10. If the panel closes while focus is in the panel (hide key, or hide button from the keyboard), focus moves to the field's toggle. Focus never goes to `body`. If the panel closes while focus is outside the panel, focus does not move.
11. Sign row hides while a sign key has focus. This happens after Enter or Space on a vowel sign key, or after a caret move. The controller does these steps in this order:
    1. It sets the flag `panelUpdating`. The focus-leave check keeps the target and the panel while the flag is set (section 4.1.1).
    2. It moves focus to the defined key: the first character key of the current page (క on the consonants page). This is the same key as the first roving tab stop (item 2). A user who typed a sign usually types a consonant next, and the consonants page starts with క.
    3. It hides the sign row. The slot keeps its height (7.4, item 1).
    4. It clears `panelUpdating` after the update is in the DOM (Svelte `tick()`).
    5. It announces the move (7.3, item 7).
    - Note: the focus moves before the row hides, so the browser never removes a focused element.

### 7.3 Announcements

1. The dock owns two visually hidden live regions with `aria-live="polite"` and `aria-atomic="true"`. They are in the DOM from app start, before any announcement. The controller writes each announcement to the region that it did not use last time, and clears the other region. Then the same text twice in a row ("ka", "ka") is announced twice.
2. Accepted key: announce the English name of the key. Example: "vowel sign i". This applies when focus is in the field and when focus is in the panel.
   - Detail of the Q9 decision: v1 announces in both cases. The controller has one flag, `announceInField` (default `true`). If KB-13a shows that a screen reader reads the field change and the announcement both, a follow-up bead sets the flag to `false` for that case. The Q9 decision does not change.
3. Backspace: announce "deleted" and the English name of the removed code point. Example: after కి, backspace removes ి and announces "deleted vowel sign i". If the code point has no key name (for example, text from paste), announce "deleted character".
4. Hold-to-repeat on backspace: announce the first deletion only. When the repeat stops, announce "deleted N characters", with N = the number of code points that the repeat removed. Do not announce each step.
5. Messages in the message line (7.1, item 9). The `role="status"` element announces them. Do not also write them to the hidden live regions.

   | Event | Message |
   |---|---|
   | Press on another unavailable key | "not available here" |
   | Backspace at offset 0 | "nothing to delete" |
   | Key press while an IME composition is open | "Finish the word in your system keyboard first" (section 4.2, step 2) |
6. A message stays visible until the next key press. To announce the same message again, clear the text and set it again in the next animation frame.
7. When the sign row shows or hides and focus is not in the sign row, do not announce it. When the row hides while a sign key has focus (7.2, item 11), announce the key name, then "vowel signs hidden". Example: "vowel sign i, vowel signs hidden". The screen reader then reads the newly focused key ("ka క") by itself.

### 7.4 Visual and motion

1. The sign-row slot always keeps its height: one or two key rows (7.5), also while the row is hidden. Keys do not move under the finger.
2. Colours. These values replace the prototype values where they are different. KB-7 tests every pair in this table in Playwright, from computed colours. Ratios are WCAG contrast ratios.

   | Pair | Light | Ratio | Dark | Ratio | Minimum |
   |---|---|---|---|---|---|
   | Key glyph on key | #111 on #fff | 18.88 | #f2f2f2 on #4a4a4e | 7.88 | 4.5 |
   | Function-key glyph on function key | #111 on #d3d6dc | 12.97 | #f2f2f2 on #2e2e31 | 12.09 | 4.5 |
   | Sign glyph on key | #0a6cff on #fff | 4.56 | #8ec2ff on #4a4a4e | 4.75 | 4.5 |
   | Pressed key: glyph on accent | #fff on #0a6cff | 4.56 | #111 on #4d9bff | 6.70 | 4.5 |
   | Selected page button: text on accent | #fff on #0a6cff | 4.56 | #111 on #4d9bff | 6.70 | 4.5 |
   | Key border against panel | #6b6f78 on #d3d6dc | 3.46 | #8a8a90 on #2e2e31 | 3.94 | 3 |
   | Unavailable key glyph on key | #6b6f78 on #fff | 5.04 | #a8a8ae on #4a4a4e | 3.73 | 3 |
   | Unavailable function-key glyph on function key | #5c6069 on #d3d6dc | 4.33 | #9a9aa0 on #2e2e31 | 4.84 | 3 |
   | Focus outline against key | #0a6cff on #fff | 4.56 | #8ec2ff on #4a4a4e | 4.75 | 3 |
   | Focus outline against panel | #0a6cff on #d3d6dc | 3.13 | #8ec2ff on #2e2e31 | 7.29 | 3 |

   The panel background is #d3d6dc (light) and #2e2e31 (dark). A key is #fff (light) and #4a4a4e (dark). These are the prototype values. The prototype's dark sign colour (#4d9bff on #4a4a4e, 3.13:1) and dark pressed state (#fff on #4d9bff, 2.82:1) fail. The table fixes them. The prototype files do not change.
3. Key border. Every key has a 1 px border with 3:1 contrast against the panel. This is the default, not only for `prefers-contrast: more`.
4. Unavailable keys. The glyph uses the unavailable colour in the table (3:1 or more). The cue that is not colour: the border is dashed and the key has no shadow. Do not use `opacity` for this state. In `forced-colors: active`, the glyph and the border use `GrayText`.
5. `prefers-contrast: more`: key borders are 2 px.
6. Selected page button: accent background, bold text and a 3 px bar under the label. Focus uses the outline in 7.2, item 9. Selection and focus look different, also without colour.
7. `forced-colors: active`: keys use `ButtonFace`, `ButtonText` and `ButtonBorder`. The pressed key and the selected page button use `Highlight` and `HighlightText`. Unavailable keys use `GrayText` (item 4).
8. If `prefers-reduced-motion: reduce` is set, show no press animation and no panel slide. Hold-to-repeat still works.
9. The panel works at 200% text zoom with no loss of keys. At 400% zoom (320 x 256 CSS px), the height cap in section 5.3 applies and the key area scrolls.
10. No function needs a long press. Hold-to-repeat on backspace is a shortcut. Single presses do the same job (WCAG 2.5.1).

### 7.5 Touch targets

| Item | Minimum | Target |
|---|---|---|
| Key height, portrait | 40 CSS px | 46 CSS px (prototype) |
| Key height, short landscape (`visualViewport.height` under 500 CSS px) | 32 CSS px | 36 CSS px |
| Key width, row of 7 keys, 320 px viewport | 24 CSS px (WCAG 2.5.8) | about 40 CSS px. Calculation: (320 − 12 padding − 6 gaps × 5) / 7 = 39.7 px |
| Sign keys, panel narrower than 480 px | 24 CSS px | Two rows of 6 keys: about 47 CSS px wide at 320 px |
| Sign keys, panel 480 px or wider | 24 CSS px | One row of 12 keys: 34 CSS px at 480 px, 44 CSS px at 600 px |
| Toggle and desktop hide button | 44 x 44 CSS px | 44 x 44 CSS px |
| Gap between keys | 4 CSS px | 5 CSS px |

Sign-row layout. One row of 12 keys at 320 px is (320 − 12 − 11 × 5) / 12 = 21 px wide. That is less than 24 px. So:

- If the panel is narrower than 480 px, the sign row has two rows. The panel width is measured in script, not by a container query. Row 1: ా ి ీ ు ూ ె. Row 2: ే ై ొ ో ౌ and virama. The slot height is two key rows and one gap.
- If the panel is 480 px or wider, the sign row has one row of 12 keys.
- Key glyphs: 24 px, or 55% of the key height if that is smaller. A narrow key caps a glyph at 64% of its width, but not below 22 px (or 55% of the key height). A glyph does not grow with the text size. Line height 1.8 (ADR-0003 rule 4).
- The key order is the binding order in both layouts. The design allows key-size changes ("Open to polish"), so this change needs no new approval.

Test (KB-7): Playwright reads the bounding box of every key at 320 x 568, 360 x 640, 568 x 320 and 1280 x 800. The test fails if a key is less than 24 x 24 CSS px. It prints every key that is less than 40 CSS px wide or high.

### 7.6 Per-field toggle

1. The toggle is a `<button type="button">` from `KeyboardToggle.svelte`. It is directly after the field in DOM order.
2. Name: "Telugu keys" (UI message catalog). It is different from the panel name "Telugu keyboard", so screen-reader users can tell the two apart. Visible content: a keyboard icon (Q6).
3. `aria-controls` is the panel `id`. `aria-expanded` is `true` when the panel is open for this field. Otherwise it is `false`. `aria-expanded` reports the panel state only. It does not mean that activation collapses the panel.
4. The target size is 44 x 44 CSS px.
5. Pointer press: section 5.1. The toggle switches between the panel and the OS keyboard. The field keeps focus.
6. Keyboard or assistive-technology activation (a `click` with no pointer press first, by the click rules in section 4.2): if the panel is closed or collapsed, open it. Then move focus to the panel's roving tab stop (7.2, item 2). If the panel is already open, Enter or Space on the toggle only moves focus to the roving tab stop. It does not collapse the panel. To collapse the panel from the keyboard, use the hide key or the hide button (section 5.1). Reason: a keyboard or screen-reader user activates the toggle to reach the keys, so a collapse at that moment would be unexpected.
7. A screen-reader user who wants the OS keyboard selects the `system` mode in settings. The assistive-technology path of the toggle always goes into the panel.
8. On fine-pointer devices, the toggle component also shows a visible hint after the button: "Alt+Down: Telugu keys" ("Option+Down: Telugu keys" on macOS). The field refers to it with `aria-describedby` until the "hint seen" flag is set (section 4.1, item 4). After that, the hint stays visible, but screen readers do not read it on each focus.
9. With TalkBack, the path from the field into the panel is: swipe right once to the toggle, then double-tap. That is 1 swipe. KB-13a tests that it takes 3 swipes or fewer.

## 8. Labels and i18n

### 8.1 Three kinds of label

| Kind | Example | Owner | Language |
|---|---|---|---|
| Key glyph | క, ◌ి | Layout data in `lang-te` | Telugu. Element has `lang="te"`. |
| Key name (first part of the accessible name; the glyph follows, section 7.1, item 3) | "ka", "vowel sign i", "virama" | Names table in `lang-te` | English in v1 |
| UI text | "Telugu keyboard", "Vowels", "Consonants", "Space", "Backspace", "Hide keyboard", "Telugu keys", "Vowel signs", "Alt+Down: Telugu keys", "vowel signs hidden", "not available here", "nothing to delete", "deleted", "deleted character", "deleted N characters", "Finish the word in your system keyboard first", "We could not load the keyboard. Reload the page to try again." | App message catalog in `apps/web` (KB-5a) | UI language. v1 has English only. |

### 8.2 Names table

1. English names are short English words that an English screen-reader voice can say. They are not a romanization (ADR-0010 section 5, rule 13, "Not romanization"). Example: ఖ is "aspirated ka", ఙ is "nga", ం is "anusvara (sunna)".
   - A short name can sound wrong in English speech. Example: "a" can sound like the letter "ay". Use names that an English voice says correctly, for example "short a" for అ and "long aa" for ఆ.
   - Two letters never have the same name, or names that an English voice says the same way (ADR-0010 section 5, rule 13). So:
     - An aspirated consonant is "aspirated" and the name of the plain consonant. Example: థ is "aspirated ta". In the romanization, త is "ta" and థ is "tha". An English voice says "kha" and "ka" the same way, and says "tha" as the "th" of "thin", which is not the sound of థ.
     - ఎ is "short eh" and ఏ is "long eh". ఓ is "long o". An English voice says "e" and "ee" the same way, and says "oo" as the sound of ఊ.
     - The sign of a long vowel has "long" in its name. Example: ా is "vowel sign long aa" and ీ is "vowel sign long ii". A test checks this for each long sign.
   - KB-13a tests every key name with NVDA and TalkBack. The test records each name that the voice says wrongly. KB-12 then fixes the table.
2. The table also stores a Telugu name for each key (for example పొల్లు for virama). v1 does not show it to screen readers. It exists for the native-speaker review (KB-12) and for a later setting.
3. All names are draft until the native speaker verifies them (factory rule 7). The table has a `verification` field for each name.
4. Script quizzes use the same names as letter names (ADR-0010 section 5, rule 13; `design/OtherTongue-luy/`, option A). A quiz reads a word as one name for each code point, in order. `letterName` in `lang-te/keyboard` returns the `KeyName` (English text and `verification`) of one code point, or `undefined`. It also has names for code points that have no key: the signs ృ and ౄ, the letters ఴ ౘ ౙ ౚ, the Telugu digits and punctuation. The player loads it with a dynamic import of `@othertongue/lang-te/keyboard`, as `apps/web/src/lib/keyboard/languages.ts` does, so it adds nothing to the app shell.

### 8.3 Fonts

1. Key glyphs and the field use the self-hosted Noto Sans Telugu stack from spike 0002: `"Noto Sans Telugu", "Nirmala UI", "Gautami", sans-serif`.
2. The font subset must include U+25CC (dotted circle), U+200C and U+200D. If the dotted circle comes from another font, the vowel sign does not attach to it.
3. Set `line-height` 1.8 or more for Telugu text in the field (spike 0002).

## 9. Performance budget

| Item | Budget | Check |
|---|---|---|
| Keyboard chunk (panel, keys, engine, `lang-te/keyboard`, names), JS gzip | 12 KiB | CI, `scripts/check-bundle-size.mjs` |
| Keyboard chunk CSS gzip | 3 KiB | CI |
| Code added to the initial app shell (controller, dock, attachment) | 2 KiB JS gzip | Existing initial budget (64 KiB JS) |
| `lang-te/text` (normalization, segmenter, comparison) | 3 KiB JS gzip, in the route chunk that uses it | CI |
| First panel open, chunk in the precache, 4x CPU throttle | 150 ms from focus to visible panel, median of 10 runs | Playwright on Chromium only (KB-11) |
| Key press to updated field, 4x CPU throttle | 16 ms (one frame), median of 10 runs | Measured inside the page: `performance.now()` from `pointerdown` to after `setRangeText`. Chromium only. Report only, no gate, until 20 CI runs show the median under 8 ms. Then a follow-up bead turns the gate on. |
| Memory | No per-key DOM rebuild. Only the sign-row visibility and the unavailable states change with context. | Code review |

Note: CPU throttling works only in Chromium (DevTools protocol). WebKit runs the functional tests but not the timing tests. CI gates the first-open time on the median, not on a single run.

Rules:

1. The dock and `keyboardTarget` load the panel with a dynamic `import()`. Nothing in the initial shell imports the panel, the engine or the layout.
2. `keyboardTarget` calls `preloadKeyboard()` when the browser is idle, for each field that it attaches. The idle timeout is 2000 ms. In a browser without `requestIdleCallback`, the load starts after the current task. A focus before the idle time starts the load of the engine and of the panel together.
3. Render the layout once for each page. Use keyed `{#each}` blocks. Change classes and attributes on context change. Do not rebuild the key tree on each key.
4. Add no runtime dependency for the keyboard. A new dependency needs an architect review.
5. `node scripts/check-bundle-size.mjs` fails if the panel (`KeyboardPanel.svelte`) is not a separate lazy chunk, or if an initial chunk imports it.

## 10. Offline

1. Workbox precaches the keyboard chunk with the app shell (`globPatterns` already includes `**/*.js`). The keyboard works on the first offline start after install.
2. A CI check confirms that the keyboard chunk is in the precache manifest (bead KB-10).
3. The keyboard makes no network request.
4. The keyboard stores no typed text. Features store answers through their own events in the append-only log.
5. The mode setting and the desktop hidden state live in the app settings store. They work offline.

## 11. State ownership summary

| State | Owner | Persisted? |
|---|---|---|
| Field text, caret, selection | Native field element (feature binds `value`) | No (the feature decides) |
| `isComposing` for a field | Field attachment | No |
| Target field, panel open, current page, context | Keyboard controller | No |
| Mode (`auto` / `system`), panel hidden on desktop | App settings store | Yes |
| Layout, rules, names | `lang-te` (static code) | Shipped in the app build |

## 12. Testing

### 12.1 Unit tests (Vitest, in each package)

Vitest runs with no layout engine. Tests of positions and computed colours belong in Playwright (12.3).

1. Port all 10 tests from `design/keyboard/compose.test.mjs`.
2. One table-driven test for each row of the composition rules table.
3. Caret in the middle of text, selection replace, selection with an ignored key, backspace with a selection, backspace at offset 0.
4. Surrogate pairs: the engine never cuts one.
5. Layout fixture test: pages, rows and sign row match `design/keyboard/`.
6. Every `KeyDef.nameId` has a name in the English table.
7. `normalizeTelugu`, `normalizeLatin`, `aksharas` and `compareAnswer`: one test for each rule in section 6. This includes the panel-versus-IME `exact` test (section 6.3, rule 8).
8. Controller: `isComposing` blocks edits and sets the message. `focusout` with `relatedTarget` in the panel keeps the target. Textarea Enter inserts `\n`.
9. Controller: the click rules in section 4.2, step 1 (pointer press, `detail === 0`, drag off while down, `pointerleave` after `pointerup` keeps the flag, `pointercancel`, stale flag after 1000 ms, a click of another key within 300 ms). Backspace announcement text, including "nothing to delete" and the repeat summary. The two live regions alternate.
10. Q10 detail (section 5.1): only character keys on the field collapse the panel.

### 12.2 Property tests (fast-check, new dev dependency, accepted by the human in Q8)

If fast-check must be removed later, use the fallback in Q15: a small seeded random generator in the test helpers, with no shrinking. The properties stay the same.

`keysFor(word)` turns a word into key presses. Build it from a hand-written table of code point to key. Do not build it from the composer or from the layout data. Then the round-trip test does not test the code against itself. If a corpus word contains a code point with no key, skip the word. The test prints the number of skipped words and the code points.

| Property | Statement |
|---|---|
| Key round trip from text | For each word in the seed corpus and for random well-formed syllable strings: `pressAll(keysFor(w)) === NFC(w)`. |
| Backspace undoes a plain insert | If a key inserts one code point and deletes none, one backspace returns the state before the key. |
| Backspace to empty | For any key sequence, backspace `n` times (n = code points) gives `""`. It never throws. |
| NFC output | For any key sequence, the result equals its own NFC form. |
| Well-formed output | For any sequence of layout keys, no vowel sign, virama or modifier follows a space, the start, or a joiner. |
| Caret independence | Keys at a caret in the middle give `composed(before) + after`. |
| Segmenter join | `aksharas(s).join('') === s` for any string. |
| Normalization idempotent | `normalizeTelugu` and `normalizeLatin` are idempotent. |
| Comparison symmetry | `compareAnswer(x, x, ...)` is `exact` for every normalized `x`. |

### 12.3 End-to-end tests (Playwright)

Depends on the Playwright, offline and axe harness (OtherTongue-uei.2). The "Engines" column gives where each group runs. Section 12.5 gives which results block.

| # | Group | Engines | Steps and checks |
|---|---|---|---|
| 1 | Pointer typing | Chromium, Firefox, WebKit | Click keys. Type a seed word. Check the field value and the caret. |
| 2 | Touch | Pixel-class Chromium with `hasTouch`, iPhone-class WebKit | Tap keys. On Pixel-class Chromium with `hasTouch`, use a real touch `tap()`: one tap on a letter key inserts exactly one character, and one tap on a sign key after a consonant inserts exactly one character (section 4.2, step 1). Check `inputmode="none"` in `auto` mode. Check that the field keeps focus. Tap the hide key. Check that the panel closes and focus is on the toggle. |
| 3 | Physical keyboard | Chromium, Firefox, WebKit | Type Latin text into the field. Check that the panel does not change it. On a coarse-pointer emulation, check that Tab, the arrow keys, Escape and Alt+Down do not collapse the panel, and that one character key does (Q10). |
| 4 | IME | Chromium, Firefox, WebKit | Dispatch `compositionstart`. Press a panel key. Check that the field does not change and that the message line shows the message. Check that the `role="status"` element existed before the message. Dispatch `compositionend`. Check that panel keys work again. |
| 5 | Keyboard only | Chromium, Firefox | In the field, press Alt+Down. Move with the arrow keys in all four directions, Home, End, Ctrl+Home and Ctrl+End (7.2, item 4). Press Enter on keys. Press Escape. Check the field value and focus. Tab out of the panel. Check that the panel closes. |
| 6 | Sign-row focus (focus move when the row hides) | Chromium, Firefox | In an empty field, press Alt+Down. Press Enter on క. Move focus to the ి sign key. Press Enter. Check: the field value is "కి", the sign row is hidden, its slot height did not change, focus is on క (the first key of the consonants page), the panel is open, the target is still set, and the live region says "vowel sign i, vowel signs hidden". Press Enter. Check: the field value is "కిక". |
| 7 | Toggle | Chromium, Firefox | Tab from the field to the toggle. Check `aria-controls`, `aria-expanded` and a 44 x 44 px box. Press Enter. Check that focus is on the first key. With the panel open, press Enter on the toggle again. Check that focus is on the first key and `aria-expanded` stays `true`. Use the desktop hide button from the keyboard. Check that focus is on the toggle and `aria-expanded` is `false`. On a fine-pointer profile, check that the Alt+Down hint is visible. |
| 8 | Gap tap | Chromium, Firefox, WebKit | Focus the field. Tap the centre of a gap between two keys. Tap the panel padding. Check that the field keeps focus and the panel stays open. |
| 9 | Drag off, then Enter | Chromium, Firefox | Press a key with the pointer. Move the pointer off the key. Release it. Focus that key from the keyboard. Press Enter. Check that exactly one character is inserted. |
| 10 | Announcements | Chromium, Firefox | Read the live regions. Press క twice: both presses produce an announcement. Backspace produces "deleted ...". Backspace at offset 0 shows "nothing to delete". Hold backspace: one announcement at the start and one at the end. Focus in the field: the accepted key is still announced. |
| 11 | Offline | Chromium | Install the service worker. Go offline. Reload. Open a keyboard field. The panel loads. |
| 12 | axe | Chromium | No violations with the panel open, in light, dark, `forced-colors` and `prefers-contrast: more`. |
| 13 | Contrast | Chromium | Read the computed colours. Check every pair in the table in section 7.4, item 2, in both themes. |
| 14 | Sign row stable | Chromium, Firefox, WebKit | Type a consonant. Check that the sign row shows and that no key bounding box outside the sign row moved. Type a vowel sign. Check that the sign row hides and that no key bounding box moved. |
| 15 | Caret move | Chromium, Firefox, WebKit | Type a word. Move the caret with an arrow key to after a consonant. Check that the sign row shows. |
| 16 | Key size | Chromium | The key-size test in section 7.5. |
| 17 | Height cap and focus not obscured (2.4.11) | Chromium, Firefox | At 320 x 256 (400% zoom on 1280 x 1024) and at 568 x 320: focus the field. Check that the panel height is at most the cap in section 5.3 and that the field bounding box is not fully covered by the panel. Move focus to a key in the scroll area. Check that the key is in view. Repeat at 320 x 256 with a sticky app header 80 px high: the header is static while the panel is open, and the field is not covered by the header or the panel. Repeat with a 3-line `<textarea>`: the line with the caret is visible. |
| 18 | Reduced motion | Chromium | Emulate it. No animation runs. |
| 19 | Screenshots | Chromium | The panel in light and dark, phone and desktop, for the Review Packet. |

KB-7 writes groups 6, 10, 12, 13, 14 and 16. KB-11 runs them in its suite and does not copy them.

The tests use a playground page at `/#/dev/keyboard`. It exists only in builds with `VITE_PLAYGROUND=true` (the e2e build). Production builds do not include it.

### 12.4 Screen-reader and device tests

| Bead | Kind | What |
|---|---|---|
| KB-0 | Manual (human) | Early check of `inputmode="none"`, focus and caret on real phones, before the production UI. |
| KB-13a | Automated | NVDA on Windows 11 and TalkBack on Android 13 over ADB, with the harness from OtherTongue-uei.10. |
| KB-13b | Manual | VoiceOver on macOS and iOS. Advisory. |
| KB-14 | Manual (human) | Full check on a real iPhone (Safari, installed PWA) and a low-end Android phone (Chrome). |

KB-13a tests, for NVDA and for TalkBack:

1. Each key name is read as the names table says (section 8.2). The test records the result when no Telugu voice is installed (7.1, item 5).
2. After a key press, the screen reader reads the new field value or the key announcement (7.3).
3. Q9: with focus in the field, the test records whether the screen reader reads the `setRangeText` change, the live region, or both.
4. Click-only path: a TalkBack double-tap on a key and NVDA browse-mode Enter on a key each insert exactly one character.
5. TalkBack: from the field, the user reaches a panel key in 3 swipes or fewer (section 7.6, item 9).
6. The sign-row focus test (12.3, group 6) with each screen reader. After a sign key, the screen reader says "vowel signs hidden", then reads the focused key క. The next Enter types క.

### 12.5 Platform policy

Decision of the human (2026-12-05, bead OtherTongue-uei.10): only automated tests block.

| Platform | Status |
|---|---|
| NVDA on Windows 11 (automated) | Blocking |
| TalkBack on Android 13 (automated, over ADB) | Blocking |
| Keyboard only in desktop Chrome and Firefox (Playwright) | Blocking |
| VoiceOver on macOS and iOS (manual) | Advisory. A failure gets a follow-up bead. It does not stop a merge. |
| JAWS | Advisory. Not tested in v1. |
| Braille displays | Advisory. Not tested in v1. |

## 13. Questions and decisions

### Decided by the human (2026-12-05)

The human approved the proposal for each question below, except Q17. Q16 adds a quiz flag to the proposal. The proposal is now the decision. For Q17, the human rejected the proposal and selected the fallback.

| ID | Question | Decision |
|---|---|---|
| Q1 | On desktop in `auto` mode, does the panel show by default on a Telugu field? | Yes. The user can hide it. The hidden state persists. |
| Q2 | Which quiz types accept romanized answers? | Digital-writing typing quizzes: script only. Core recall quizzes: casual romanization allowed. Decided via H2 (curriculum.md), 2026-12-06. |
| Q3 | How does a `near` answer (one akshara wrong, 3 or more aksharas) score? | Counts as wrong for spaced repetition. The UI shows the diff and says "almost". |
| Q4 | Digits page and word suggestions: v1 or later? | Later. One bead each after v1. |
| Q5 | Latin-to-Telugu transliteration on a physical keyboard: v1 or later? | Later. It needs romanization rules from Phase 1. |
| Q6 | Visible labels on function keys (space, enter, hide): English words or icons? | Icons, with English accessible names. |
| Q7 | Who checks the keyboard on a real iPhone and Android phone, and when? | The human: KB-0 before KB-5a, and KB-14 before Gate G3. |
| Q8 | Accept fast-check as a dev dependency? | Yes. It is test-only and has no runtime cost. H-1 is closed. |
| Q9 | If a screen reader does not announce a `setRangeText` change while focus is in the field, do we also announce accepted keys in that case? | Yes, with the same live region as 7.3, item 2. Decide after KB-13. Implementation detail (accessibility review): v1 announces in both cases, with a flag to turn off the field case after KB-13a (section 7.3, item 2). |
| Q10 | On a touch device with a physical keyboard (iPad with Magic Keyboard), `(pointer: coarse)` can stay true. Is the panel over a physical keyboard wanted? | No. Collapse the panel on the first physical character key (section 5.1). Detail (accessibility review): section 5.1 lists the keys that never collapse the panel. |
| Q11 | v1 keeps the engine inside `lang-te`, not as its own package. Accept? | Yes. Move it to its own package when a second language exists. |
| Q14 | iPad: the user detaches the physical keyboard while the field keeps focus and the panel is collapsed. What happens? | The panel stays collapsed until the next tap on the field or the toggle. No detach event exists to react to. |
| Q15 | If fast-check is rejected in the future, what replaces it? | A seeded random generator in the test helpers (about 20 lines), with no shrinking. Failures print the seed and the key sequence. |
| Q16 | Do Telugu digits ౦-౯ and ASCII digits 0-9 compare as equal in answers and in dictionary search? | Yes, unless the quiz specifically tests Telugu numerals. A quiz that tests Telugu numerals sets the flag `requireTeluguDigits`. Then ASCII digits do not match (sections 6.1 and 6.3). |
| Q17 | The approved design hides the sign row when the character before the caret is not a consonant or a virama. A hidden key takes keyboard and screen-reader focus with it. Should the sign keys always show, as unavailable keys? | No. Keep auto-hide; focus moves to the first character key of the current page, క on the consonants page (fallback). Section 7.2, item 11 gives the steps. |

### Technical (answer in the named bead)

| ID | Question | Where |
|---|---|---|
| Q12 | Desktop: the panel root calls `preventDefault` on `pointerdown` and `mousedown` (section 4.1, item 7). Does this keep focus in the field in Chrome, Firefox and Safari, also for a press on a gap? Is a `touchstart` handler also needed on iOS? | KB-0 (desktop browsers and phones), then KB-11. KB-0 result 2026-12-06: desktop Chrome 158 keeps focus. iOS Safari 27.2 keeps focus without a `touchstart` handler (the page had only `pointerdown` and `mousedown` handlers on the panel). The `mousedown` handler is the one iOS needs (see section 14, item 3). Desktop Firefox 161.0.1: focus stayed on all presses (reported by the owner). Desktop Safari is not checked. |
| Q13 | Listen to `selectionchange` on the document (all engines) or on the field element (newer engines only)? | KB-5a. Proposal: listen on the document and filter by `document.activeElement === target`. |

### Still open: for the native speaker

First answers from the native speaker on 2026-12-05 (`content/review/2026-12-05-seed-batch.md`). "Unknown" means the speaker does not know. KB-12 must find a second source for those items, for example a Telugu teacher or school textbooks.

| ID | Question | Answer (2026-12-05) |
|---|---|---|
| Q-N1 | Do learners need ఌ ౡ ౘ ౙ ౚ ఀ on the keys? Is ఱ still taught? | No. Do not put them on the keys. |
| Q-N2 | Check the English and Telugu names of every key (for example పొల్లు for virama, సున్నా for anusvara). | Unknown. Still open. |
| Q-N3 | Is the key order on each page the order learners know (వర్ణమాల)? | Unknown. Still open. |
| Q-N4 | If a learner leaves out ఁ (candrabindu), is the answer still correct? If yes, list it as an accepted form in the content, or add a normalization rule. | Unknown. The speaker sees ఁ only in old books. |
| Q-N5 | Is it correct to treat a word with ZWNJ (visible virama) and the same word with a conjunct as the same answer? | Both forms are common. Treat them as the same answer (section 8, step 2 stays). |
| Q-N6 | Should the sign ృ be on the sign row (కృష్ణ, ప్రకృతి)? The approved sign row does not have it. Today the learner types ృ with the ఋ key on the vowels page. | Unknown. Still open. |

The speaker also said: most people type Telugu in Roman letters today, and Telugu keyboards are not common. Bead OtherTongue-6l7.22 records this for the product plan.

## 14. Unverified items

1. Spike 0003 modeled the layout on the iOS Telugu keyboard from memory. No one has checked the sign row, long-press variants or backspace on an iPhone. The approved design stands on its own. Do not call it "the iOS layout" in code, docs or UI until bead KB-14 confirms it.
2. `inputmode="none"` hides the OS keyboard on current iOS Safari and Android Chrome. **Android Chrome with Gboard: confirmed on one device** (KB-0, 2026-12-06: Nexus 6, LineageOS 20, Android 13, Chrome 158.0.8127.107, Gboard 18.6.3; taps sent by adb, not a finger). A tap on the field opened no keyboard. The viewport did not shrink. **iOS Safari: confirmed on one device** (KB-0, 2026-12-06: iPhone 15 Pro Max, iOS 27.2.1 (reported by the owner), Safari 27.2; a person tapped). A tap on the field showed the caret and opened no keyboard. The viewport stayed at 775 CSS px.
3. `preventDefault` on `pointerdown` keeps focus and the caret in the field on iOS Safari. **Android Chrome with Gboard: confirmed on the same device.** Taps on keys, on a dead area and on the panel padding kept focus in the field. The caret stayed where `setRangeText` and `setSelectionRange` put it. **iOS Safari: focus and the caret stayed on one device** (same iPhone, a person tapped): taps on keys and on a dead area kept them. A tap in the panel padding was not tested on iOS. This test did not separate `pointerdown` from `mousedown`: iOS sends `mousedown` after `pointerup` even when `pointerdown` is prevented, and focus moves at that `mousedown`. The panel needs its `mousedown` handler on iOS. **Desktop Chrome 158: confirmed** (Playwright with the mouse). Presses on a key, in a gap, on the padding and on the dead area kept focus. A press with no release in a gap also kept focus (script output).
   - Finding: a tap in the middle of a 16 CSS px gap between two keys, 8 CSS px from each key, went to a key on Android Chrome. The key fired and entered its character. A tap in the padding 9 CSS px from a key did the same. Taps farther from a key reached the panel itself. The spec gaps are 4 to 5 CSS px (section 8), so a gap tap enters a character. This is expected for a key panel. Do not rely on a gap to absorb a tap. One adb tap in each case gave these results. A finger may be moved from farther away. On iOS Safari the `pointerdown` target for a gap tap was the panel, but the `click` went to a key and entered its character, and focus stayed in the field. Chrome sent no `mousedown` for panel taps: the prevented `pointerdown` was enough on Android.
4. A blur and refocus in one tap handler applies a changed `inputmode` (per-field toggle). **Android Chrome with Gboard: confirmed on the same device, for a `click` handler.** Switching `inputmode` from `none` to `text`, with a blur and refocus, opened Gboard. The viewport shrank from 599 to 251 CSS px. Switching back closed it. The field had focus after both. **iOS Safari: confirmed on the same iPhone, for a `click` handler.** The toggle opened the iOS keyboard (viewport 775 to 453 CSS px). A second tap closed it. The field had focus after both. **Desktop Chrome 158: the field had focus after both toggles, and `inputmode` changed.** Desktop Firefox 161.0.1: the toggle worked without an on-screen keyboard (desktop has none), as the owner reported. Not checked: a `pointerdown` handler, and a toggle while a keyboard is composing a word.
5. ZWJ and ZWNJ rendering in Noto Sans Telugu on Android, iOS and desktop is not checked.
6. Screen readers announce a field change made with `setRangeText`. Not checked. KB-13a checks it for NVDA and TalkBack. KB-13b checks VoiceOver.
7. TalkBack sends a `click` with no `pointerdown` for a double-tap, and moves its focus to a key that gets DOM focus from code. Not checked. KB-13a checks it.
8. Android Chrome touch adjustment can send a tap near the panel edge to a page control outside the panel (an unintended submit or focus loss). Not checked. KB-6 and KB-14 check it with a real finger: a tap in the top padding of the panel, and a tap beside a narrower desktop-width panel, must not reach page content. If it does, make the dock an opaque full-width hit area with top padding of at least 8 CSS px.
9. Gaps and padding are visual only on touch devices (KB-0). Android Chrome retargets the `pointerdown` of a gap tap to the nearest key. On iOS Safari the `pointerdown` target stays the panel, and only `mousedown` and `click` go to the key. A key press from a gap on iOS therefore comes at release, with no pressed state. The spike fired keys on `click` and never ran the `pointerdown` path of section 4.2. Keep `aria-disabled` on unavailable keys and never use the native `disabled` attribute, or a tap near one goes to a neighbor key. In test 6 of section 4.1.1, assert focus and panel state only. Do not assert that no character was entered.

## 15. Proposed beads

Each bead fits in one PR. "Spec" means this spec merged. IDs are local to this list. The `pm` agent makes the real beads with dependencies.

### Prerequisites and decisions (to create)

| ID | Title | Area | Label | Depends on |
|---|---|---|---|---|
| P-1 | App settings store (Dexie-backed, offline, reactive) | builder-web | phase-2 | none (Phase 2 work, to create) |
| P-2 | Self-host and subset Noto Sans Telugu (spike 0002) | builder-web | phase-2 | none (to create) |
| H-1 | Decide: accept fast-check as a dev dependency (Q8) | human | human | Decided 2026-12-05: accepted. Do not create this bead. |
| OtherTongue-uei.10 | Automate screen-reader tests: NVDA on Windows 11 and TalkBack on Android 13 over ADB | qa | phase-2 | Exists. KB-11 and KB-13a depend on it. |

### KB-0: Device check of inputmode, focus and caret

- **Area:** qa (needs the human with an iPhone and an Android phone; label `human`)
- **Description:** Make a throwaway page in `spikes/keyboard-input/`. It has one `<input inputmode="none">`, a few buttons that edit it with `setRangeText`, and the per-field toggle (blur and refocus). The human opens it on an iPhone and an Android phone over the LAN.
- **Acceptance criteria:**
  - Each item 2 to 4 in section 14 is marked confirmed or refuted, with device, OS and browser version.
  - The check records: no OS keyboard opens; focus stays in the field after a button press; the caret is at the right place; a dispatched `InputEvent` reaches a listener on the field and the field value matches.
  - The same page has a panel-like `div` with gaps between its buttons. A tap on a gap keeps focus in the field (Q12).
  - The same page is also opened in desktop Chrome, Firefox and Safari to answer Q12.
  - If an item fails, the architect updates this spec before KB-5a starts.
- **Depends on:** Spec

### KB-1: `lang-te` package and engine module

- **Area:** builder-web
- **Description:** Add `packages/lang-te` with the internal engine module (section 3.2). Add `packages/*` to the root workspaces. Add the lint rule that keeps Telugu imports out of `src/engine/`. Add Vitest, type check and lint for the package to CI.
- **Acceptance criteria:**
  - `applyKey`, `applyBackspace` and `applyEdit` match the behaviour table in section 3.2.
  - Unit tests cover caret, selection, ignored keys, offset 0, `replaces` and surrogate pairs.
  - The package `tsconfig` has no DOM types in `lib`.
  - `npm test`, `npm run check` and `npm run lint` pass in CI.
- **Depends on:** Spec

### KB-2: Telugu composer and layout data

- **Area:** builder-web
- **Description:** Add the `./keyboard` export. Port `design/keyboard/compose.mjs` to a TypeScript `Composer`. Add the layout data and the names table (English and Telugu, draft).
- **Acceptance criteria:**
  - All 10 tests from `design/keyboard/compose.test.mjs` pass in Vitest.
  - One table-driven test exists for each row of the composition rules table.
  - The layout fixture test matches `design/keyboard/` (pages, rows, sign row, order).
  - Every key has an English and a Telugu name. Each name has `verification: "draft"`.
- **Depends on:** KB-1

### KB-3: Property tests for composition

- **Area:** qa
- **Description:** Add fast-check. Add the composition properties in section 12.2 and the independent `keysFor` table. Run them over the seed corpus words.
- **Acceptance criteria:**
  - All composition properties in section 12.2 run in CI with a fixed seed and at least 1000 runs each.
  - A failing property prints the shrunk key sequence.
  - The round-trip property passes for every corpus word that has keys. The test prints the skipped count.
  - `keysFor` does not import the composer or the layout.
- **Depends on:** KB-2

### KB-4: Normalization, akshara segmenter and answer comparison

- **Area:** builder-web
- **Description:** Add the `./text` export: `normalizeTelugu`, `normalizeLatin`, `aksharas`, akshara diff and `compareAnswer` (section 6).
- **Acceptance criteria:**
  - One unit test exists for each rule in sections 6.1 to 6.4. This includes the format characters U+200B, U+FEFF, U+200E, U+200F and U+00AD.
  - The panel-versus-IME fixture gives `exact` (section 6.3, rule 8).
  - The tests in romanization.md section 7, tests 5 and 6, pass: the main form and the alternatives (`otherForms`), and the hint cases. The `otherAcceptSets` and `ambiguous` contract (section 6.4, rule 8) is tested, including `siblings` and `inTarget`.
  - `AksharaDiff` has a text form for the UI (section 6.3, rule 7).
  - The digit step (section 6.1, step 6) and the `requireTeluguDigits` flag (section 6.3, rule 1) work. The digit tests in section 6.3, rule 9 pass.
  - Segmenter tests use fixed expected arrays, including `మ్ము`, `క్ష`, `స్త్ర` and a ZWNJ case. They do not call `Intl.Segmenter`.
  - Idempotence, segmenter-join and comparison-symmetry properties pass.
  - A 2-akshara answer with one wrong akshara is `wrong`, not `near`.
  - The export size is 3 KiB gzip or less.
- **Depends on:** KB-1

### KB-5a: Keyboard controller, field attachment and message catalog

- **Area:** builder-web
- **Description:** Add the controller, the `keyboardTarget` attachment and a minimal `KeyboardDock.svelte` that loads a stub panel with a dynamic import (sections 4.1 to 4.4). Add the two announcement live regions in the dock and the announcer in the controller (section 7.3). Add the UI message catalog if it does not exist.
- **Acceptance criteria:**
  - A test field with `bind:value` updates when the controller applies an edit.
  - The caret is at `edit.caret` after each edit. `inputType` follows section 4.2, step 6.
  - Tests 1 to 6, 9 and 10 in section 4.1.1 pass. Test 7 (toggle) belongs to KB-8. Test 8 (sign row hides) belongs to KB-6. The panel root runs the same focus-leave check as the field.
  - The click rules in section 4.2, step 1 have unit tests. One click, one touch tap, one Enter, and Enter after a mouse drag off each insert exactly one character.
  - The panel root calls `preventDefault` on `pointerdown` and `mousedown`.
  - The live regions are in the DOM from app start. Two equal announcements in a row are both announced. Backspace announcements follow section 7.3, items 3 and 4. The `announceInField` flag exists and defaults to `true`.
  - While `isComposing` is true, keys do not change the field and the message shows. `focusout` and the toggle reset `isComposing`.
  - `apps/web` imports the engine only through `@othertongue/lang-te/keyboard`.
  - `context` updates on `input` and `selectionchange`.
  - The panel module is not in the initial chunk (Vite manifest check). The shell grows by 2 KiB JS gzip or less.
- **Depends on:** KB-1, KB-0

### KB-5b: Panel placement and dev playground

- **Area:** builder-web
- **Description:** Add placement rules 1, 2 and 4 in section 5.3 (safe area, scroll padding, scroll into view, desktop width). Add the `/#/dev/keyboard` playground behind `VITE_PLAYGROUND`. Rule 3 (landscape height cap) belongs to KB-6.
- **Acceptance criteria:**
  - A production build does not contain the playground (build output check).
  - The focused field stays visible above the panel at 320 x 568 portrait and 568 x 320 landscape. Manual screenshots in the PR are enough. KB-11 adds the automatic check.
- **Depends on:** KB-5a

### KB-6: Keyboard panel UI

- **Area:** builder-web
- **Description:** Build `KeyboardPanel.svelte` and `Key.svelte` from the layout data. Include the header row (page buttons, message line, desktop hide button), the sign row (auto-hide with a fixed-height slot, one or two rows by width, section 7.5), the bottom row (space, backspace, Enter, hide on touch), hold-to-repeat and light and dark themes.
- **Acceptance criteria:**
  - The panel matches the binding behaviour list in `design/keyboard/README.md`.
  - Unavailable keys get `aria-disabled="true"` and the unavailable style (section 7.4, item 4).
  - The sign row hides as in the approved design. If a sign key has focus when it hides, the steps in section 7.2, item 11 run. Test 8 in section 4.1.1 passes.
  - The sign row has two rows below a panel width of 480 px and one row at 480 px or more (section 7.5).
  - The message line contains a `role="status"` span that is in the DOM from panel mount (section 7.1, item 9).
  - The height cap in section 5.3, rule 3 works in portrait and landscape. The key area scrolls inside the cap when needed.
  - Key glyphs use the Noto Sans Telugu stack and `lang="te"`.
  - The touch hide key closes the panel and moves focus to the toggle.
  - Key heights follow section 7.5.
  - Screenshots in light and dark, phone and desktop, are in the PR.
- **Depends on:** KB-2, KB-5a, KB-5b

### KB-7: Keyboard accessibility

- **Area:** builder-web
- **Description:** Add the items in section 7: accessible names with the glyph (Label in Name), the 2D roving focus grid, page buttons with `aria-pressed`, Escape, focus after hide, the announcements, `forced-colors`, `prefers-contrast: more`, reduced motion, key borders, the unavailable style and the colours in section 7.4.
- **Acceptance criteria:**
  - Each item in sections 7.1 to 7.5 has a test or a checked line in the PR.
  - axe reports no violations on the playground page with the panel open.
  - Playwright checks every colour pair in section 7.4, item 2, in light and dark, from computed colours.
  - Playwright checks that keys do not move when the sign row shows or hides.
  - The sign-row focus test (section 12.3, group 6) passes in Chromium and Firefox.
  - The key-size test (section 7.5) passes.
  - Each key's accessible name contains its visible glyph, with `lang="te"` on the glyph.
  - KB-7 writes the Playwright groups 6, 10, 12, 13, 14 and 16 in section 12.3.
- **Depends on:** KB-6, OtherTongue-uei.2

### KB-8: Keyboard mode setting and show/hide logic

- **Area:** builder-web
- **Description:** Add the `auto` and `system` modes, coarse-pointer detection, `inputmode` switching, the per-field toggle (`KeyboardToggle.svelte`, section 7.6), the desktop hide button with persisted state, the "hint seen" flag, and the physical-key collapse on touch devices (section 5.1, Q10 and its detail).
- **Acceptance criteria:**
  - Each cell of both tables in section 5.1 has a test.
  - The toggle meets every item in section 7.6: name, `aria-controls`, `aria-expanded`, 44 x 44 px, focus into the panel on keyboard activation, visible Alt+Down hint on fine-pointer devices.
  - Test 7 in section 4.1.1 passes.
  - After the hide key or the hide button from the keyboard, focus is on the toggle.
  - Only character keys on the field collapse the panel (section 5.1, Q10 detail).
  - The setting works offline and survives a reload.
  - A change of pointer type updates the mode without a reload.
- **Depends on:** KB-5a, P-1

### KB-9: Font subset check for keyboard glyphs

- **Area:** builder-web
- **Description:** Check that the self-hosted Noto Sans Telugu subset contains U+25CC, U+200C and U+200D. Add a CI check that reads the font file's character map.
- **Acceptance criteria:**
  - CI fails if one of the three code points is missing from the subset.
  - A screenshot shows ◌ి, ◌ు and ◌ై rendered with the sign on the dotted circle.
- **Depends on:** P-2

### KB-10: Bundle and precache budgets for the keyboard chunk

- **Area:** builder-web
- **Description:** Extend `scripts/check-bundle-size.mjs` with named budgets for lazy chunks (section 9). Check that the keyboard chunk is in the Workbox precache manifest.
- **Acceptance criteria:**
  - CI fails if the keyboard chunk is more than 12 KiB JS gzip or 3 KiB CSS gzip.
  - CI fails if the keyboard chunk is missing from the precache manifest.
  - The script prints the size of each named chunk.
- **Depends on:** KB-6

### KB-11: End-to-end tests for the keyboard

- **Area:** qa
- **Description:** Write the Playwright tests in section 12.3 against the playground page. Reuse the KB-7 tests. Add the automatic placement check from KB-5b (group 17). Record the timings in section 9 on Chromium.
- **Acceptance criteria:**
  - All test groups in section 12.3 run in CI on the engines in the table. Functional tests run on Chromium, Firefox and WebKit.
  - The keyboard-only groups (5, 6, 7 and 9) pass in Chromium and Firefox. They block a merge (section 12.5).
  - Group 17 passes at 320 x 256 and 568 x 320: the panel does not fully cover the focused field (WCAG 2.4.11).
  - Timing tests run on Chromium only. The first-open median of 10 runs meets section 9 at 4x CPU throttle. The key-press time is reported, not gated.
  - The tests pass offline after the service worker installs.
- **Depends on:** KB-7, KB-8, KB-10, OtherTongue-uei.2, OtherTongue-uei.10

### KB-12: Native-speaker review of keys and comparison rules

- **Area:** linguist
- **Description:** Prepare a review sheet for questions Q-N1 to Q-N6 and for every key name. Send it in the weekly native-review batch. Apply the answers to the layout data and names table in a follow-up PR.
- **Acceptance criteria:**
  - The sheet lists every key with its glyph, English name and Telugu name.
  - The native speaker answers Q-N1 to Q-N6. The answers are recorded in this spec.
  - Verified names have `verification: "native-verified"`. Only the native speaker's answer sets this value.
- **Depends on:** KB-2

### KB-13a: Automated screen-reader tests (NVDA and TalkBack)

- **Area:** qa
- **Description:** Use the harness from OtherTongue-uei.10. Write the tests in section 12.4 for NVDA on Windows 11 and TalkBack on Android 13 over ADB.
- **Acceptance criteria:**
  - Every test in section 12.4 runs for NVDA and for TalkBack: key names, field value after a key, Q9, the click-only path (TalkBack double-tap, NVDA browse-mode Enter), the 3-swipe path to the panel, and the sign-row focus test.
  - The results are blocking (section 12.5).
  - A results table lists each screen reader, test and result. It records the behaviour with no Telugu voice installed.
  - The Q9 result is recorded in this spec. If both the field change and the announcement are read, a follow-up bead sets `announceInField` to `false` for that screen reader.
  - Each key name that the voice says wrongly is listed for KB-12.
  - Every failure has a follow-up bead.
- **Depends on:** KB-7, KB-8, KB-12, OtherTongue-uei.10

### KB-13b: Manual VoiceOver check (advisory)

- **Area:** qa
- **Description:** Run the KB-13a test list by hand with VoiceOver on macOS Safari and iOS Safari. On macOS, also check that Option+Down in an attached field moves focus into the panel with VoiceOver on, and that VoiceOver does not take the key first (section 4.1, item 5).
- **Acceptance criteria:**
  - A results table lists each test and result for each platform.
  - Every failure has a follow-up bead. A failure does not block a merge (section 12.5).
- **Depends on:** KB-13a

### KB-14: Device verification on iPhone and Android

- **Area:** qa (needs the human with an iPhone; label `human`)
- **Description:** Test the finished keyboard on a real iPhone (Safari and installed PWA) and a low-end Android phone. Check item 1 and item 5 in section 14. Compare with the iOS Telugu keyboard.
- **Acceptance criteria:**
  - Items 1 and 5 in section 14 are marked confirmed or refuted, with the device and OS version.
  - Spike 0003 and this spec are updated with the results.
  - Every failure has a follow-up bead.
- **Depends on:** KB-11, KB-9

### KB-16 (later): Settings for switch and tremor users

- **Area:** builder-web
- **Description:** Add settings: activate a key on release instead of on press, the hold-to-repeat delay and rate, and row scanning for switch users.
- **Acceptance criteria:**
  - Each setting works offline and survives a reload.
  - With "activate on release", a press that moves off the key does not type.
  - Row scanning reaches every key with one switch.
- **Depends on:** KB-8, KB-11

### KB-17 (later): Optional romanized preview

- **Area:** builder-web
- **Description:** Add an optional line under the field that shows the field text in romanized form. The form is the casual form, not ISO 15919 (human decision 2026-12-06). It is off by default. It helps learners and screen-reader users check what they typed.
- **Acceptance criteria:**
  - The preview updates on each `input`. It is not a live region.
  - The setting is off by default and survives a reload.
- **Depends on:** KB-8, Phase 1 romanization rules

### Dependencies for features that use the keyboard

The typing-quiz, dictionary-search and digital-writing beads depend on KB-4, KB-7 and KB-8. They attach the keyboard with `keyboardTarget` and compare answers with `compareAnswer`. They are not part of this list.
