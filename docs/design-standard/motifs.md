# 9. Motifs and drawings

A motif is a drawing that gives the app the character of a language or of a festival. Core owns the slots: their count, their size and their place. A skin gives the drawing for each slot.

A motif never carries meaning. Words carry the meaning. Thus each motif is `aria-hidden="true"`, it takes no pointer input, and it is hidden or an outline with forced colors.

## Slots

The app has 5 slots. A page has no other place for a decoration.

| Id | Owner | Slot | Size | Color |
| --- | --- | --- | --- | --- |
| `s-motif-letter` | Language skin | The logo tile | 1.5 rem in a tile of `--c-size-logo` | `--s-color-on-accent` |
| | | The next-lesson card, at the lower right, in part outside the card | 11 rem | `--s-color-accent-faint`. In the Script place: `--s-color-second-faint` |
| | | The greeting panel of the sign-in pages | 10 rem | `--s-color-accent-faint` |
| | | The icon of the Script place | 1.25 rem | The text color of the place button |
| `s-motif-end` | Language skin | The lesson-end drawing | Largest width `--c-layout-width-columns` | The decoration colors of the skin |
| | | The small form: in the result "Right", in a note for a new feature, and in the day line at an end (stage 2) | `--c-icon-size-large` | `--s-color-deco` |
| | | The small form in the day chip (stage 2) | `--c-icon-size-place` | `--s-color-deco` |
| | | The flower of the drawing, in the day row of the "Today" card (stage 2): its 3 rings of petals and its center, without the 14 small pieces around it | 3.25 rem | The decoration colors of the skin |
| `f-motif-card` | Festival skin | The next-lesson card of Learn and of Script, in place of the letter | 9.5 rem | `--s-color-accent-faint`. In the Script place: `--s-color-second-faint` |
| `f-motif-badge` | Festival skin | The upper right corner of the logo tile, on each page that shows the tile. Not on a task page, and not in the review portal | 1.0625 rem | The festival colors, with an outline of 1.5 units in `--s-color-bg` |
| `f-motif-tile` | Festival skin | The festival notice. Also beside the name of a culture note, on each day of the year | 4.5 rem. In the culture note: 5.5 rem | The festival colors |

Rules:

1. A motif is the id of a drawing file. It is not a custom property ([Tokens](tokens.md#names)).
2. A drawing is an SVG symbol in the app shell. It is not a font, not a bitmap and not a `data:` image.
3. `s-motif-letter` is a letter of the script, as text in `--s-script-font` with weight 700. It is the one motif that is text. It has `aria-hidden="true"`, and the name of the language is in words near it ([The active language](layout-navigation.md#the-active-language)).
4. **The large letter is the letter of the skin, on each card.** The mockups differ here. The frames of the other languages and the festival frames draw the letter of the skin. Screens 2n, 3 and 12 of option B draw the first letter of the word of the card (న, త). The standard takes one letter for each skin, because a letter that changes with the content is content, and each such letter then needs the native speaker check. The `accessibility` agent and the human can change this ([R8](changing-the-standard.md#open-decisions)).
5. A drawing is in the padding or in a fixed corner of its box. It adds no box, and no control moves when the drawing is there or not there.
6. The drawing on the next-lesson card is the one drawing behind text ([the declared case](color/pairs.md#the-declared-case)). It has one flat color and no opacity.
7. A task page has no motif: a lesson step, a quiz, a review item, a form and the review portal. The one exception is the small flower in the result "Right".
8. With forced colors, each festival drawing and the letter on the card are hidden. The lesson-end drawing is an outline in `CanvasText`. This outline is not drawn in the mockups. The flower of the "Today" card is the same outline. The small form is hidden, because `--s-color-deco` is then `Canvas`.
9. A language with no confirmed motif uses core with no motif: the logo tile has the letter, and the lesson end has no drawing. The Telugu skin has a [named exception](#named-exception-the-telugu-skin).
10. [Festivals](festivals.md#rules) says which pages show a festival drawing (rule 6 of that chapter). The [named exception](#named-exception-the-telugu-skin) does not cover a festival drawing. A festival skin decorates the app only after a native speaker confirms it (proposal: [D15](changing-the-standard.md#open-decisions)).

## Drawing rules

The mockups give a basis for these rules. They are the rules for each new drawing.

1. **Colors:** a drawing uses only tokens. A skin drawing uses `--s-color-deco`, `--s-color-deco-2`, `--s-color-deco-line`, `--s-color-accent` and `--s-color-second`. A festival drawing uses `--f-color-1` to `--f-color-3`. A drawing in a slot with one color uses `currentColor`.
2. **Count of colors:** 4 fill colors or less, and one outline color.
3. **Lines:** an outline is thin: 0.8 units on a drawing of 128 units (the flower), 1.6 units on a drawing of 120 units (a festival drawing). Line ends and joins are round.
4. **Shapes:** flat fills. No gradient, no shadow, no texture and no photograph.
5. **No text** in a drawing, and no digit. The one exception is `s-motif-letter`.
6. **Smallest size:** the badge is 17 px. At that size a drawing is one shape with an outline in the page color. A drawing with more than one part needs 4.5 rem or more. The one exception is the flower of the "Today" card: the mockups draw its 3 rings of petals and its center at 3.25 rem, without the 14 small pieces ([Slots](#slots)).
7. **No meaning:** a drawing never is the one sign of a state.
8. Each drawing is new work of this project. Do not copy a drawing of another product, and do not trace a photograph.
9. Each drawing has a light and a dark form through its tokens only. It has no second file for the dark theme.

A festival drawing is one SVG symbol for each slot. The symbol of the card has the view box `0 0 120 120`, the symbol of the badge has `-10 -10 20 20`, and the symbol of the tile has `0 0 72 72`. The symbol of the card has no color of its own: the slot gives its one color. The 24 symbols of the Telugu skin are the first set ([Telugu skin](skins/telugu.md#drawings-of-the-drawn-skins)).

**Not in this version:** a grid and a construction guide for a new motif (how to build a flower or a letter mark step by step). The mockups have one skin drawing and 2 festival drawings, which is not a sufficient basis. The design bead of the second language skin must add it.

## The lesson-end drawing

The lesson-end drawing is the small celebration of a lesson. The language skin gives it.

| Part | In the Telugu skin |
| --- | --- |
| Subject | A marigold, seen from above ([Telugu skin](skins/telugu.md#motif-and-drawings)) |
| Structure | 3 rings of petals (16, 12 and 8 petals) around a center. 14 small pieces (squares on their corner, and dots) around the flower |
| View box | 328 by 192 units. The flower has a diameter of 120 units |
| Colors | Outer ring `--s-color-deco`. Second ring `--s-color-deco-2`. Inner ring `--s-color-deco`. Center `--s-color-accent`. Petal outline `--s-color-deco-line`. Pieces: `--s-color-accent`, `--s-color-second`, `--s-color-deco-2` |

Rules for the drawing of each skin:

1. It is the same drawing at each lesson end. It does not grow with a count, and it does not show a score. The Easter egg "One more ring of petals" is the one proposed exception ([Easter eggs](patterns/easter-eggs.md)).
2. Its parts are separate SVG parts, so that the motion can open them one after the other ([Motion](motion.md#named-motions)).
3. With reduced motion, the open drawing and its pieces show at once.
4. The buttons of the lesson end are there from the start.
5. It has no sound, no confetti that falls across the page, and no motion after its end.
6. On a festival day the drawing does not change. Proposal of the designer. **Open: the human decides ([D16](changing-the-standard.md#open-decisions)).**
7. The drawing is a decoration. As an Easter egg it can be a `button` with a name ([Easter eggs](patterns/easter-eggs.md)).

## Which motif a language gets

1. A motif comes from an everyday craft or a thing of the home that people of that language name as theirs: a floor drawing, a weave, a tile, a flower.
2. No flag, no map, no religious symbol, no costume, no food cliché and no monument.
3. A language that many countries share gets a motif that does not belong to one country only.
4. No person, no face, no mascot and no animal as a character.
5. **A native speaker of the language confirms the motif and its name before it ships.** Until then, the language uses core with no motif (rule 9 of [Slots](#slots)). The one exception is below.
6. The letter of `s-motif-letter` is the first letter of the script in its usual order, or the letter that a native speaker selects. It is not a letter with a second meaning.

The motifs of the 4 sample skins are placeholders. The designer made them to show the slot. They make no claim about a culture.

**These 6 rules are for the motifs of a language skin:** `s-motif-letter` and `s-motif-end`. They are not the rules for a festival drawing. A festival drawing obeys the [drawing rules](#drawing-rules) and the [rules of respect](festivals.md#rules-of-respect), and a reader confirms it. Example: the Dasara skin of Telugu draws a bird on a branch, and its Christmas skin draws a paper star. Decision of the designer: [R18](changing-the-standard.md#open-decisions).

### Named exception: the Telugu skin

No native speaker has confirmed the marigold or the letter అ of the Telugu skin. The human decided that 3 parts ship without the confirmation. On 2026-12-26 the human added 4 uses of the marigold in stage 2, in 2 decisions:

| What the decision adds to the exception | Human decision, exact words | Local date |
| --- | --- | --- |
| The marigold of the lesson end | "Ship it unconfirmed" | 2026-12-25 |
| The small marigold in the result "Right", and the letter అ on the logo tile. This decision also names the marigold of the lesson end | "Yes, all ship (Recommended)" | 2026-12-25 |
| The letter అ in its other places: the next-lesson card, the sign-in pages and the icon of the Script place | "Yes, ship all 3 (Recommended)" | 2026-12-25 |
| The small marigold in the day chip and in the note "New: days practiced", and the marigold of the "Today" card | "Yes, ship it" | 2026-12-26 |
| The small marigold in the day line of the list of gains, at a lesson end and at the end of a short review | "Yes, I agree with the recommendation to include the marigold." | 2026-12-26 |

Bead OtherTongue-cdta.76 gets the confirmation from the native speaker. The exception is for these parts of the Telugu skin only: the 3 parts of 2026-12-25 and the 4 uses of 2026-12-26. It covers each place of the letter అ as a motif. Rules 5 and 9 stay in force for each other motif and for each other language.

The last row is the answer to [D25](changing-the-standard.md#answered-decisions). The mockups of option A draw the small marigold in the day line, and the first question of 2026-12-26 did not name that line. Thus the human got a second question on the same day. The recommendation in the answer is the proposal of the designer: the flower ships in the day line ([Lines at an end](components/learning.md#lines-at-an-end), rule 7).

## Illustration

**Not in this version.** The mockups have no illustration other than the motifs above: no scene, no character and no picture for a unit. If a later design bead adds an illustration, it takes a slot from this chapter, or it adds a slot as a change of the standard ([chapter 16](changing-the-standard.md)).
