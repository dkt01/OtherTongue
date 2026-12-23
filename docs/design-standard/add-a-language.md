# 14. Add a language

A new language costs a skin and not a redesign. This chapter is the check list for a language skin. [The Telugu skin](skins/telugu.md) is the complete example. [The outlines](skins/outlines.md) show the work for 4 more languages.

## What a language skin is

A language skin gives values for the slots that core owns. It adds no component, no layout and no new token name.

| Part | The skin gives | Owner chapter |
| --- | --- | --- |
| Palette | 4 numbers for the recipe: 2 hues and 2 saturation values | [Recipe](color/recipe.md#inputs) |
| Script type | 5 values: font stack, size factor, smallest size, line height, cluster width | [Type](type.md#the-5-values-of-a-skin) |
| Path | The count of tile columns on a phone: 1 or 2 | [Layout](layout-navigation.md#home-on-a-phone) |
| Places | If the language has the Script place, and its name | [Layout](layout-navigation.md#places) |
| Helpers | The list of helpers, with the name of each switch | [Patterns](patterns/README.md#helpers) |
| On-screen keys | The keys, their order and their rules, or none | [Input](components/input.md#on-screen-keys) |
| Motif | The letter (`s-motif-letter`) and the lesson-end drawing (`s-motif-end`) | [Motifs](motifs.md) |
| Festivals | A list of festivals, each with a festival skin and a culture note | [Festivals](festivals.md) |
| Easter eggs | Ideas that use the script or the craft of the language. Optional | [Easter eggs](patterns/easter-eggs.md) |

A skin cannot change: a core token, a component, a template, the navigation model, a motion, the meaning colors, the focus ring, or a fixed term of the interface.

## Before the design

1. **A native speaker is there for the language.** A skin cannot ship with no native speaker, because the motif, the letter, the festival list and each word need a person who can confirm them.
2. The content plan of the language exists ([docs/plan.md](../plan.md)). The skin does not come before the content.
3. Read the stress points of the nearest outline ([outlines](skins/outlines.md)). If the language has a property that no outline has (for example: a script from right to left, a script whose baseline slopes, or 3 scripts in one language), a design bead extends the standard first ([Not in this version](layout-navigation.md#not-in-this-version)).

## Check list

### Palette

1. Select the main hue `h1` and the second hue `h2`. Obey [the rules for the inputs](color/recipe.md#rules-for-the-inputs).
2. Compare `h1` with the hue of each language that the app has. A person can tell 5 or 6 hues apart in the usable band. With 7 languages or more, 2 of them have hues that a person cannot tell apart. **Color is not the identity of a language.** The name is.
3. Do not select a hue because of a flag, a party, a faith or a sports team.
4. Run the recipe. Tune `sL` and `sD` only if the main color looks gray or too bright.
5. CI passes: each pair of the pair list, in the 2 themes.
6. Look at the percent of pair 42 and of pair 43 ([table](color/recipe.md#inputs-and-results-of-the-5-palettes)). The percent is the strength of the drawing on the next-lesson card. It is 16 at most, and a lower value gives a weaker drawing. The Telugu palette has 9% and 6% in the light theme and 16% in the dark theme. If a value is below 16, a person judges if the letter on the next-lesson card is still in view. If it is not, select other inputs, or wait for a later version of the recipe ([L1](changing-the-standard.md#open-decisions)).
7. A person looks at the home page, a quiz with its 2 results and the draft banner in the 2 themes.
8. Do not type a color by hand. Do not correct one color of the output.

### Script type

1. Select the font stack. A font that the app hosts needs an ADR, as Telugu has [ADR-0003](../adr/0003-telugu-fonts.md): license, weights, file size, loading. **Open: needs an ADR ([A4](changing-the-standard.md#open-decisions)).**
2. Measure the line height that the tallest cluster needs with that font, with marks above and below the line. Add room for a helper above the line (furigana), if the language has one.
3. Set the smallest size. The script text must be larger than the Latin text near it, with one exception: a language with no new script.
4. Measure the mean cluster width with the real font, on a list of words from the content. Do not take the value of an outline: those values come from the device fonts of one computer.
5. Set the size factor so that a usual word of the content fits a tile at the top size.
6. Test the longest word of the content in each slot: a tile, the next-lesson card, the large word card, a quiz choice, a key, a button.
7. Test for a cut mark: no box cuts a vowel sign, a head line or a mark above or below the line.
8. State how a line breaks. If the script has no spaces, the content marks the words.

### Path, places and helpers

1. Set the count of tile columns on a phone. Use 1 if a usual word of the content has more than 4 wide clusters. The winding path is not a promise for each language.
2. State if the language has the Script place. Give its name in 1 word ("Script", "Writing"). A language with no new script has 3 places.
3. List the helpers and the name of each switch. Each name is 1 word.
4. State the order of the helper lines below a word.
5. If the script has a helper above the line (`ruby`), test it with NVDA, VoiceOver and TalkBack.

### On-screen keys

1. State if a typed answer needs keys: a full panel, a short row of letters, or none.
2. A full panel needs its own design and spec, as Telugu has [docs/specs/keyboard.md](../specs/keyboard.md). The human approves the layout.
3. Obey [the height of a key](components/input.md#the-height-of-a-key).
4. A language that types through an input method of the device has no component in this version.

### Motif

1. Propose the letter and the lesson-end drawing. Obey [Which motif a language gets](motifs.md#which-motif-a-language-gets) and [Drawing rules](motifs.md#drawing-rules).
2. The lesson-end drawing has separate parts for the motion, and a small form for the result "Right".
3. **A native speaker confirms the letter, the drawing and its name.** Until then the language ships with no drawing.
4. Check the drawing with forced colors and with reduced motion.

### Festivals

1. Propose a festival list with balance across regions and faiths ([Rules of respect](festivals.md#rules-of-respect)).
2. For each festival, do [Add a festival](add-a-festival.md).
3. A language can ship with no festival.

### Words

1. Each word of the language in the interface comes from the content pack. A skin has no text of the language other than the letter and the names of the language.
2. The name of the language is given in English and in its own script, for the sheet "Your languages".
3. A native speaker verifies each sample word that a mockup shows, or the mockup says "sample text".

## Before the skin ships

1. CI passes: the palette, the pair list, the checks of the script type (smallest size, font sources).
2. The tests of [Accessibility](accessibility.md#tests) pass with the skin: split words, sideways scroll, pinned parts, forced colors.
3. The `accessibility` agent reviewed the skin in the 2 themes.
4. A native speaker confirmed the motif, the letter, the names and each festival that has a decoration.
5. The skin has a file in `skins/`, with the same sections as [the Telugu skin](skins/telugu.md).
6. With 2 languages or more, the logo tile is a button. The test with users of that control is done ([The active language](layout-navigation.md#the-active-language)).

## What must not occur

- A new component for one language.
- A color that a person typed.
- A change of a core token to make one script fit.
- A motif with no native speaker.
- A page where only the skin shows the active language. The name of the language is always in words.
