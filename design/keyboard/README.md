# Telugu on-screen keyboard: selected design

- **Status:** Selected. The human approved this prototype on 2026-12-05 ("looks great").
- **Source:** copied without changes from `spikes/keyboard/` (spike OtherTongue-iq3.9, report [docs/spikes/0003-keyboard.md](../../docs/spikes/0003-keyboard.md)).
- **Spec:** [docs/specs/keyboard.md](../../docs/specs/keyboard.md).
- **Bead:** OtherTongue-6l7.2.

The files keep their spike comments ("throwaway"). Do not edit them. They are the reference that the production build must match. If the design changes, the human approves the change, and the spec records it.

## Files

| File | Content |
|---|---|
| `index.html` | Clickable prototype: pages, tabs, sign row, bottom row, light and dark theme |
| `compose.mjs` | Pure composition rules and backspace |
| `compose.test.mjs` | Node tests (10). Run: `node --test design/keyboard/compose.test.mjs` |

## How to open

A module import does not work from `file://`. Start a static server in this folder and open `index.html`. Example: `python -m http.server 8765`.

## Binding behaviour

The production keyboard must keep these behaviours. A change needs the human's approval.

| Area | Binding behaviour |
|---|---|
| Layout pages | Two pages: vowels and consonants. Two tabs switch between them. The consonants page opens first. |
| Vowels page | Row 1: అ ఆ ఇ ఈ ఉ ఊ ఋ. Row 2: ఎ ఏ ఐ ఒ ఓ ఔ ౠ. Row 3: ం ః ఁ. |
| Consonants page | Five rows in alphabet order: క ఖ గ ఘ ఙ చ ఛ / జ ఝ ఞ ట ఠ డ ఢ / ణ త థ ద ధ న ప / ఫ బ భ మ య ర ల / వ శ ష స హ ళ ఱ. Then one row: virama, ం ః ఁ, ZWNJ, ZWJ. |
| Sign row | Shows only when the character before the caret is a consonant or a virama. Keys show the sign on a dotted circle (◌ా). Keys in order: ా ి ీ ు ూ ె ే ై ొ ో ౌ, then virama. |
| Sign keys | A sign key sends the independent vowel. The composition rules turn it into a sign. The UI has no vowel-sign logic. |
| Composition rules | The rules table in docs/spikes/0003-keyboard.md, section "Composition rules". `compose.mjs` is the reference implementation. |
| Backspace | One press removes one code point. It undoes one key press. Hold to repeat. |
| Bottom row | Space and backspace. |
| Focus | A key press does not move focus away from the text field. |

## Open to polish

These parts can change in the production build without a new approval:

- Colours, key size, spacing, corner radius and shadows. They must meet the contrast and touch-target rules in the spec.
- Tab labels and the hint text.
- Labels for the virama, ZWNJ and ZWJ keys.
- Hold-to-repeat timing (prototype: 450 ms delay, then 80 ms).
- Press feedback.
- The code-point and cluster counter under the text field. It is a debug aid. Remove it.

## Required changes (from the spec)

The spec adds these items. They are not in the prototype:

1. The sign-row slot keeps the height of one key row. Keys must not move when the sign row shows or hides.
2. The bottom row gets an Enter key and, on touch devices, a hide key.
3. Keys that the rules ignore in the current context (for example, a virama at the start) show as unavailable.
4. The dark-theme sign-key colour must meet 4.5:1 contrast.

## Not verified

The spike modelled the layout on the iOS Telugu keyboard from memory. **No one has checked it on an iPhone.** The design is approved as our own design. Do not describe it as "the iOS layout" until a device check confirms it.
