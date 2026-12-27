# Telugu skin

Telugu is the first language skin, and it is complete. A new skin has the same sections ([Add a language](../add-a-language.md)).

**Not native-verified.** Each Telugu word, each festival name, each greeting, the festival list, each culture note and each festival drawing in this file is a draft. No native speaker has verified it. The motif and the letter are a proposal of the designer. A native speaker confirms each before it ships. There is a named exception. On 2026-12-25 (local date) the human decided that 3 parts ship unconfirmed. The parts are the marigold of the lesson end, the small marigold in the result "Right" and the letter అ in each of its places. The words of the human were "Ship it unconfirmed", "Yes, all ship (Recommended)" and "Yes, ship all 3 (Recommended)". On 2026-12-26 (local date) the human added 4 uses of the marigold in stage 2. The first 3 are the day chip, the "Today" card and the note "New: days practiced". The words of the human were "Yes, ship it". The fourth use is the day line at an end. The words of the human were "Yes, I agree with the recommendation to include the marigold." No native speaker has confirmed the marigold or the letter. Bead OtherTongue-cdta.76 gets the confirmation ([the exception](../motifs.md#named-exception-the-telugu-skin)).

| Fact | Value |
| --- | --- |
| Skin id | `te` (`data-skin="te"`) |
| Name in English, name in the script | Telugu, తెలుగు |
| Places | Learn, Script, Dictionary, You |
| Tile columns on a phone (`--s-layout-path-columns`) | 2 |
| Helpers | Romanization, English, Sound |
| On-screen keys | A full panel with 2 pages |
| Letter (`s-motif-letter`) | అ |
| Lesson-end drawing (`s-motif-end`) | A marigold |
| Festival skins drawn | `sankranti`, `ugadi`, `ramzan`, `bathukamma`, `dasara`, `deepavali`, `christmas`, `new-year`. No reader has confirmed one |

## Palette

**The Telugu palette is the output of [the recipe](../color/recipe.md).** The human decided this on 2026-12-23 ([D1](../changing-the-standard.md#answered-decisions)).

**The Telugu colors of the cdta.1 mockups differ from this table.** The mockups draw a palette that a designer made by hand. 17 of the 21 UI colors differ ([Telugu and the mockups](../color/recipe.md#telugu-and-the-mockups)). The [reference page](../../../design/standard/index.html) shows the colors of this table.

The character of the palette: a strong pink as the main color (the color of kumkum), a blue-green as the second color (the color of a peacock feather), marigold yellows for the decoration, and a tint of the main hue in the text, the lines and the dark surfaces.

| Input of the recipe | Value | Note |
| --- | --- | --- |
| Main hue `h1` | 338 | The hue of the mockup main color |
| Second hue `h2` | 185 | The hue of the mockup second color |
| `sL`, `sD` | 82, 100 | The defaults |

A script made this table with the recipe code of the mockup generator, the test of [step 13](../color/recipe.md#the-edge-color) and these 4 inputs. Code that gives each value of this table again is the recipe.

| Token | Light | Dark |
| --- | --- | --- |
| `--s-color-bg` | `#FFF8FA` | `#210F16` |
| `--s-color-surface` | `#FAE9EF` | `#301720` |
| `--s-color-card` | `#FFFFFF` | `#3B1D28` |
| `--s-color-text` | `#30121D` | `#FFF3F7` |
| `--s-color-text-muted` | `#71505D` | `#DBBDC8` |
| `--s-color-line` | `#987C86` | `#AB8794` |
| `--s-color-line-soft` | `#F1D2DE` | `#552E3C` |
| `--s-color-accent` | `#DA165E` | `#FF7AAB` |
| `--s-color-on-accent` | `#FFFFFF` | `#340717` |
| `--s-color-accent-text` | `#C01151` | `#FF8FB8` |
| `--s-color-accent-soft` | `#FCE1EB` | `#542134` |
| `--s-color-track` | `#EACFD9` | `#633445` |
| `--s-color-second` | `#0E7781` | `#62D0DA` |
| `--s-color-second-soft` | `#D9F2F4` | `#133E42` |
| `--s-color-deco` | `#FFC233` | `#FFCB52` |
| `--s-color-deco-2` | `#F59E0B` | `#F59E0B` |
| `--s-color-deco-line` | `#B45309` | `#7A4A00` |
| `--s-color-deco-soft` | `#FFEDBF` | `#4A3508` |
| `--s-color-key-fn` | `#F1D5DF` | `#552E3C` |
| `--s-color-accent-faint` | `#DD2B6C` | `#DF6893` |
| `--s-color-second-faint` | `#1C7F88` | `#58B1BB` |
| `--s-color-shadow` | `#0000000A` | `#00000040` |
| `--s-color-shadow-2` | `#DA165E1F` | `#0000004D` |
| `--s-color-shadow-3` | `#DA165E42` | `#00000000` |

The 2 colors of the drawing on a card come from steps 17 and 18 of the recipe. In the light theme, the drawing is at 9% on the card of Learn and at 6% on the card of Script. In the dark theme it is at 16% on the 2 cards. At 9% and 6% the letter is weak: [L1](../changing-the-standard.md#open-decisions).

### Ratios

The ratio of each pair of [the pair list](../color/pairs.md#the-list) for this palette. Each pair passes. The lowest text ratio of pairs 1 to 41 is 4.93:1 (pair 11, light theme). In the dark theme it is 5.59:1 (pair 23). The lowest text ratio of the 47 pairs is 4.52:1 (pair 43, light theme). The lowest ratio of a mark is 3.08:1 (pair 46, light theme).

| No. | Use | Light | Dark |
| --- | --- | --- | --- |
| 1 | Text on the page | 16.31:1 | 16.96:1 |
| 2 | Text on a side surface | 14.61:1 | 15.30:1 |
| 3 | Text on a card | 17.07:1 | 13.94:1 |
| 4 | Muted text on the page | 6.67:1 | 10.59:1 |
| 5 | Muted text on a side surface | 5.97:1 | 9.55:1 |
| 6 | Muted text on a card | 6.98:1 | 8.71:1 |
| 7 | Muted text on a done tile | 5.69:1 | 7.37:1 |
| 8 | Accent text on the page | 5.83:1 | 8.63:1 |
| 9 | Accent text on a card | 6.10:1 | 7.09:1 |
| 10 | Accent text on selected | 4.97:1 | 6.01:1 |
| 11 | Text on the main button and the next-lesson card | 4.93:1 | 7.25:1 |
| 12 | Text on a done tile and on selected | 13.91:1 | 11.81:1 |
| 13 | Text on a unit header with the second soft fill | 14.60:1 | 10.81:1 |
| 14 | Muted text on a unit header with the second soft fill | 5.97:1 | 6.75:1 |
| 15 | Text on a unit header with the decoration soft fill | 14.73:1 | 10.76:1 |
| 16 | Muted text on a unit header with the decoration soft fill | 6.02:1 | 6.72:1 |
| 17 | Text in the second color on the page | 5.05:1 | 10.09:1 |
| 18 | Text in the second color on a card | 5.28:1 | 8.30:1 |
| 19 | Text on the next-lesson card of the Script place | 5.05:1 | 10.09:1 |
| 20 | Text on a function key | 12.46:1 | 10.54:1 |
| 21 | Right answer | 8.15:1 | 10.20:1 |
| 22 | Wrong answer | 8.73:1 | 9.97:1 |
| 23 | Link on the right-answer bar | 5.31:1 | 5.59:1 |
| 24 | Draft banner | 7.70:1 | 9.32:1 |
| 25 | Error text on the page | 6.95:1 | 10.73:1 |
| 26 | Error text on a card | 7.28:1 | 8.82:1 |
| 27 | Edge of a control and path line on the page | 3.61:1 | 5.79:1 |
| 28 | Edge of a control on a card | 3.78:1 | 4.76:1 |
| 29 | Done path line, edge of a selected item | 4.71:1 | 7.53:1 |
| 30 | Progress fill on its track | 3.39:1 | 4.09:1 |
| 31 | Focus ring on the page | 5.95:1 | 12.16:1 |
| 32 | Focus ring on a card | 6.23:1 | 9.99:1 |
| 33 | Focus ring on a side surface | 5.33:1 | 10.97:1 |
| 34 | Focus ring on a selected fill | 5.08:1 | 8.46:1 |
| 35 | Focus ring on a second soft fill | 5.33:1 | 7.75:1 |
| 36 | Focus ring on a decoration soft fill | 5.38:1 | 7.71:1 |
| 37 | Focus ring on the bar of a right answer | 5.42:1 | 7.88:1 |
| 38 | Focus ring on the bar of a wrong answer | 5.29:1 | 8.60:1 |
| 39 | Focus ring on a draft fill | 5.55:1 | 7.71:1 |
| 40 | Accent text on a side surface | 5.22:1 | 7.78:1 |
| 41 | Key edge on the keyboard panel | 3.23:1 | 5.22:1 |
| 42 | Text on the drawing of the next-lesson card | 4.53:1 | 5.50:1 |
| 43 | Text on the drawing of the next-lesson card of the Script place | 4.52:1 | 7.36:1 |
| 44 | Edge of a control on the bar of a right answer | 3.29:1 | 3.75:1 |
| 45 | Edge of a control on the bar of a wrong answer | 3.21:1 | 4.10:1 |
| 46 | Edge of a control on a notice and on a selected fill | 3.08:1 | 4.03:1 |
| 47 | Edge of a selected item on a card | 4.93:1 | 6.19:1 |

## Script type

[ADR-0003](../../adr/0003-telugu-fonts.md) fixes the font and the line height.

| Token | Value | Note |
| --- | --- | --- |
| `--s-script-font` | `'Noto Sans Telugu', 'Nirmala UI', 'Gautami', sans-serif` | The app hosts Noto Sans Telugu, with the weights 400 to 700 |
| `--s-script-scale` | 1 | The top sizes of core are made for Telugu |
| `--s-script-size-min` | 1.375rem (22 px) | Before stage 0, the app had this value as `--te` |
| `--s-script-leading` | 1.8 | ADR-0003 |
| `--s-script-cluster` | 1.3 | Measured by the designer on one computer. Stage 0 writes this value ([ADR-0021](../../adr/0021-design-token-architecture.md), section 2.2). A new measure with the hosted font is later work, and no bead has it yet. Its value goes into `packages/lang-te/skin/skin.json`, and the generator writes it into the token file (section 2.3) |

1. Telugu text is larger than the Latin text near it, and it has more line height.
2. A Telugu word is never split over 2 lines.
3. The sizes of the app before stage 0 map to the core sizes: `--te-mid` to `--c-script-size-list`, `--te-big` to `--c-script-size-grid`, `--te-huge` to `--c-script-size-hero` ([Type](../type.md#script-sizes)).
4. The line height of large Telugu text in the mockups is below 1.8. That is open: [A5](../changing-the-standard.md#open-decisions).
5. A phrase of the content can have 2 or 3 words (తెలుగు వచ్చా?). On a tile it uses 2 lines of whole words before its size goes down.

## Helpers

| Helper | Switch | What it shows |
| --- | --- | --- |
| Romanization | "Romanization" | The casual romanization of the word: the first item of `romanization_casual[]` ([romanization spec](../../specs/romanization.md)). Example: amma, namaskaaram |
| English | "English" | The meaning |
| Sound | "Sound" | The audio button and the line "Synthetic voice" |

1. The romanization is the spelling that people type in messages. It has no macron and no dot. The ISO form is not a helper.
2. The romanization has `lang="te-Latn"`.
3. The order below a word is: romanization, then the meaning.
4. A typed answer accepts each listed spelling. The welcome page says so: "English letters are fine".
5. Each rule of the romanization is a draft of the linguist agent. No rule is native-verified.

## Script page

The place "Script" holds the script lessons and the letters.

| Part | Value |
| --- | --- |
| Title and first line | "Script". "Letters and reading. You do not need the speaking lessons first." |
| Next-lesson card | In the second color (`--s-color-second`), so that the place differs from Learn. Kicker "Next script lesson · Unit 4 · Lesson 8". The word of the card is the letters of the lesson (త ల మ). Button "Open script lesson" |
| Path | The script lessons of each unit, as word tiles. A tile shows the first letter of its lesson, its romanization and "the letter …" |
| Letters | A [letter grid](../components/learning.md#letter-grid) with the heading "Letters": each letter with its name, its romanization and its state |
| Layout | Phone: the card, the path, then the letters. Desktop: the letters are the side column |

1. The script lessons and the speech lessons are 2 strands of one course. A tile of the path of Learn names its strand: "Script" or "Speech".
2. The icon of the place is the letter అ.
3. The name of a letter in English ("the letter aa", "the letter ta (dental)") is content.

## On-screen keyboard

The layout and the rules of the keys are the selected design of [design/keyboard](../../../design/keyboard/README.md) and the [keyboard spec](../../specs/keyboard.md). The standard does not change them. It gives the look ([On-screen keys](../components/input.md#on-screen-keys)).

| Part | Value |
| --- | --- |
| Pages | 2 pages with 2 tabs: "Consonants" (it opens first) and "Vowels" |
| Consonants page | 5 rows of 7 letters in alphabet order, then one row of marks |
| Sign row | 12 keys: 11 vowel signs on a dotted circle (◌ా) and the virama. It shows only after a consonant or a virama. Its slot keeps the height of one row |
| Bottom row | Space (3 parts wide), then 3 keys: backspace, Enter and hide keyboard |
| Grid | 7 columns. The sign row has 6 columns on a phone and 12 on desktop |
| Key height | `--c-size-key` on a phone, because the consonants page has more than 4 rows. The bottom row is `--c-size-target`. On desktop each key is `--c-size-target` |
| Colors | Letter keys `--s-color-card`. Sign keys `--s-color-accent-soft`. Function keys `--s-color-key-fn`. Enter `--s-color-accent` |
| Setting | "Telugu keyboard": "Automatic" shows the keys on the screen. "System" uses the keyboard of the device |
| Switch at the field | "Telugu keys" |
| Names of the keys | Each character key has an English name before its glyph: "ka క", "vowel sign i ి". A function key has an English name only. The names are in the names table of the package `lang-te` ([keyboard spec](../../specs/keyboard.md), sections 7.1 and 8.2). Each name is a draft until a native speaker verifies it |

The layout is the design of this project. No person has checked it against the Telugu keyboard of a phone.

## Motif and drawings

| Motif | Drawing | Reason |
| --- | --- | --- |
| `s-motif-letter` | అ, the first letter of the Telugu alphabet | The script is the identity of the language |
| `s-motif-end` | A marigold, seen from above: 3 rings of petals around a center ([Motifs](../motifs.md#the-lesson-end-drawing)) | Proposal of the designer. The mockups give no reason. A native speaker says if the flower fits |
| The small form of `s-motif-end` | A small marigold, in `--s-color-deco` | It marks the result "Right". In stage 2 it is also in the day chip, in the note "New: days practiced" and in the day line at an end |
| The flower of `s-motif-end` | The marigold at 3.25 rem, in the decoration colors: its 3 rings of petals and its center, without the 14 small pieces around it | Stage 2: the drawing of the day row of the "Today" card |

1. The 2 motifs are a proposal. A native speaker confirms the letter, the flower and its name before stage 1 ships. The [named exception](../motifs.md#named-exception-the-telugu-skin) has 3 parts: the marigold of the lesson end, the small marigold in the result "Right" and the letter అ. It covers each place of the letter. The human decided on 2026-12-25 (local date): "Ship it unconfirmed", "Yes, all ship (Recommended)" and "Yes, ship all 3 (Recommended)". On 2026-12-26 (local date) the human added 3 uses of stage 2 to the exception: the small marigold in the day chip and in the note "New: days practiced", and the marigold of the "Today" card. The words of the human were "Yes, ship it". On the same day the human added a fourth use: the small marigold of the day line at an end ([D25](../changing-the-standard.md#answered-decisions)). The words of the human were "Yes, I agree with the recommendation to include the marigold." No native speaker has confirmed the marigold or the letter. Bead OtherTongue-cdta.76 gets the confirmation.
2. The path, the tiles and the unit stamp are core. They are not Telugu motifs.
3. The proposed Easter eggs of this skin are in [Easter eggs](../patterns/easter-eggs.md#the-ideas-of-the-telugu-skin).

**Illustration:** the Telugu skin has no illustration other than these motifs and the festival drawings. The mockups draw no scene, no person and no picture for a unit.

## Festival skins

**Draft. Not native-verified.** Each name, each greeting, each note, each drawing and each color of this part is a proposal for the readers ([Festivals](../festivals.md)). No reader has confirmed a drawing or a color. The [named exception](../motifs.md#named-exception-the-telugu-skin) does not cover a festival drawing. A festival skin decorates the app only after a reader confirms it (proposal: [D15](../changing-the-standard.md#open-decisions)).

The human owns the list. On 2026-12-23 the human accepted the Telugu list of [the plan](../../../content/plans/2026-12-23-festivals.md) (its section 1), and added New Year's Day. The list has 8 festivals of the kind "decorate" and 8 of the kind "note only". The records are in `content/te/festivals/`. They are content, and the content is the source of each name and each text.

### The decorated festivals

Each of these 8 festivals has a festival skin. On 2026-12-27 the human selected the drawings of each skin from the 3 options of bead OtherTongue-cdta.34. The words of the human were "I agree with the recommendations except I like A better for Dasara".

| No. | Festival | Telugu (draft) | Romanization | When | Why it is in the list | Skin | Drawing |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Sankranti | సంక్రాంతి | sankranti | Middle of January | Harvest festival of many Telugu families | `sankranti` | A muggu at the door |
| 2 | Ugadi | ఉగాది | ugadi | March or April | Telugu New Year | `ugadi` | A raw mango and neem flowers |
| 3 | Ramzan | రంజాన్ | ramzan | The date follows the moon | Telugu-speaking Muslim families | `ramzan` | A bowl of sheer khurma |
| 4 | Bathukamma | బతుకమ్మ | bathukamma | September or October | The flower festival of Telangana | `bathukamma` | Loose flowers of the season |
| 5 | Dasara | దసరా | dasara | September or October | Many Hindu families of Andhra Pradesh and Telangana. The largest festival of Telangana | `dasara` | A palapitta (a blue bird) on a branch |
| 6 | Deepavali | దీపావళి | deepavali | October or November | Festival of lights | `deepavali` | Lamps |
| 7 | Christmas | క్రిస్మస్ | christmas | 25 December | Telugu-speaking Christian families | `christmas` | A paper star lamp |
| 8 | New Year's Day | కొత్త సంవత్సరం | kotha samvatsaram | 1 January | The human added it on 2026-12-23. People of each community say the greeting of the day | `new-year` | A cake on a stand |

1. The number of a row is the place of the festival in the list. The app uses it on a day with 2 festivals ([Festivals](../festivals.md#rules), rule 12).
2. The human accepted the name కొత్త సంవత్సరం on 2026-12-25, with no answer of a reader.
3. The reasons of rows 5 and 8 are draft texts from the plan (its section 1.1, rows A5 and A8). The `linguist` agent wrote them, and no reader has verified them.
4. The first form of this list had 2 ideas that the plan doubts: "a crescent and lamps" for Ramzan (part 6.5 of the plan) and "a stack of flowers" for Bathukamma (part 6.6). No selected drawing shows a moon or a stack of flowers.

The 8 festivals of the kind "note only" have a culture note and no skin: Bonalu, Vinayaka Chavithi, Sri Rama Navami, Maha Shivaratri, Bakrid, Muharram, Good Friday and Easter, and Medaram Jatara (the plan, section 1.2).

### Colors of the drawn skins

This table is the source of the 48 values ([Where each value is](../README.md#where-each-value-is)). The 12 values of `sankranti` and `deepavali` are the values of the mockups of bead OtherTongue-cdta.1. The other 36 values are from bead OtherTongue-cdta.34, and the human accepted them on 2026-12-27 ("Accept all"). No text uses a festival color. The names of the colors for people are in [the README of the drawings](../../../design/OtherTongue-cdta.34/README.md#colors).

| Festival skin | Token | Light | Dark |
| --- | --- | --- | --- |
| `sankranti` | `--f-color-1` | `#E9A100` | `#FFC233` |
| `sankranti` | `--f-color-2` | `#2E7D32` | `#81C784` |
| `sankranti` | `--f-color-3` | `#C2185B` | `#FF8FB6` |
| `ugadi` | `--f-color-1` | `#3F8F2F` | `#9BD17F` |
| `ugadi` | `--f-color-2` | `#E0A800` | `#FFD95A` |
| `ugadi` | `--f-color-3` | `#8D5A2B` | `#D9A76A` |
| `ramzan` | `--f-color-1` | `#D99A00` | `#FFCB52` |
| `ramzan` | `--f-color-2` | `#0F7C7A` | `#6FD3CF` |
| `ramzan` | `--f-color-3` | `#8A4B2A` | `#E0A27E` |
| `bathukamma` | `--f-color-1` | `#E0A800` | `#FFD24D` |
| `bathukamma` | `--f-color-2` | `#B83280` | `#F29BCB` |
| `bathukamma` | `--f-color-3` | `#3C8A3F` | `#8FD08F` |
| `dasara` | `--f-color-1` | `#E07B00` | `#FFB74D` |
| `dasara` | `--f-color-2` | `#4F8A2B` | `#A8D67E` |
| `dasara` | `--f-color-3` | `#1976B8` | `#7CC4F5` |
| `deepavali` | `--f-color-1` | `#E08A00` | `#FFC233` |
| `deepavali` | `--f-color-2` | `#4B3BAE` | `#B7ACFF` |
| `deepavali` | `--f-color-3` | `#A5451F` | `#F0946C` |
| `christmas` | `--f-color-1` | `#C62828` | `#FF8A80` |
| `christmas` | `--f-color-2` | `#E0A100` | `#FFD54F` |
| `christmas` | `--f-color-3` | `#2E7D32` | `#81C784` |
| `new-year` | `--f-color-1` | `#1565C0` | `#90CAF9` |
| `new-year` | `--f-color-2` | `#E8590C` | `#FFAB7A` |
| `new-year` | `--f-color-3` | `#D9A400` | `#FFD24D` |

### Drawings of the drawn skins

The id of a choice is the skin and the letter of its option: `sankranti-b` is option B for Sankranti.

| Skin | Choice | `f-motif-card` | `f-motif-badge` | `f-motif-tile` |
| --- | --- | --- | --- | --- |
| `sankranti` | `sankranti-b` | One muggu: 8 petals around a center, 8 dots and a square on its corner | The 4 long petals of the muggu, as one shape | The same muggu in the 3 colors |
| `ugadi` | `ugadi-a` | A raw mango on its stem with 2 leaves, and a sprig of neem flowers | A raw mango with a leaf | The mango and the sprig in the 3 colors |
| `ramzan` | `ramzan-a` | A bowl with 3 slices of nut in it, and 2 dates | A bowl | The bowl with 3 dates, in the 3 colors |
| `bathukamma` | `bathukamma-a` | 4 flowers, one plume of gunugu and 2 leaves | A tangedu flower with 5 petals, as one shape | 5 flowers, one plume of gunugu and 4 leaves |
| `dasara` | `dasara-a` | The bird on a branch with 2 leaves | A blue feather | The bird and the branch in the 3 colors |
| `deepavali` | `deepavali-a` | 3 lamps | A small lamp | 3 lamps with their light, and 3 stars |
| `christmas` | `christmas-a` | A star on its string, with a small star cut out of its center | A star in the gold color | A red star with a gold center, on its string, with 2 tassels |
| `new-year` | `new-year-c` | A cake on a stand | A cake on a stand | A cake with icing on a stand, in the 3 colors |

1. **The source of a drawing** is one SVG symbol in the design files of bead OtherTongue-cdta.34: `option-a.html`, `option-b.html` (for `sankranti-b`) and `option-c.html` (for `new-year-c`) in [design/OtherTongue-cdta.34](../../../design/OtherTongue-cdta.34/README.md). The id of a symbol is the skin, the slot and the letter of the option: `ugadi-tile-a`. A copy changes no path. The reference page has the same 24 symbols.
2. **The drawings of `deepavali`** are the lamps of the mockups of bead OtherTongue-cdta.1, with no change. The 3 small shapes above the lamps are stars. They do not move, and they are not a fireworks effect.
3. **The kites of the mockups left the Sankranti skin.** The plan says that a muggu fits more regions than kites (its part 6.1). The kites stay in the design files as `sankranti-a`.
4. **3 badges differ from their tile on purpose.** The badge of `dasara` is a feather, because a small blue bird can look like the logo of another product. The badge of `christmas` has the gold color, because a red star with 5 points is also the sign of political parties. The badge of `bathukamma` is a tangedu flower, because the lesson-end drawing of this skin is a marigold.
5. **No stack of flowers, no moon, no fireworks.** No drawing shows a deity, a place of worship or a ritual object. No drawing has text, a digit or motion.
6. **No reader has confirmed a drawing.** A reader sees each skin on a drawing sheet, in a festival batch of bead OtherTongue-cdta.39 ([spec](../../specs/festivals.md), section 3, rule 10). On 2026-12-27 the human accepted the rule for the drawing sheet: "Accept as written (Recommended)". A change of a drawing or of a color after a reader confirmed it needs a new confirmation, with a new sheet (the spec, section 3, rules 9 and 10).
7. **The notice at large text.** "Bathukamma" is the one English name of the 8 that needs a break in the notice ([The notice](../festivals.md#the-notice), rule 8). At 320 px with 200% text, the box of the notice is 256 px wide, and the name is 287 px wide in the heading. The `accessibility` agent and the designer measured this on the design files. No break point is selected yet.

**Open doubts of the selected drawings.** The human selected each drawing with these doubts on record. Each sheet has one row for each open doubt of its choice. [The README of the drawings](../../../design/OtherTongue-cdta.34/README.md#doubts) has the full text and the sources.

| Choice | Open doubt |
| --- | --- |
| `sankranti-b` | The pattern of the muggu is new work, and it is not a copy of a known muggu. Some families put a small heap with a flower on the muggu, and that heap is a thing of worship (knowledge of the designer, not verified). The drawing does not have the heap |
| `ugadi-a` | Neem flowers are white, and the drawing has them in yellow |
| `ramzan-a` | The drawing has dates beside the bowl. Dates belong to the month of fasting more than to the festival day. The name and the spelling of the dish are not verified: this is a doubt about a text, not about the drawing |
| `bathukamma-a` | Gunugu is from the knowledge of the designer. The plan names tangedu and marigold |
| `dasara-a` | 3 open doubts. The list below this table has them |
| `deepavali-a` | The plan records no doubt |
| `christmas-a` | The star recalls the star of the Christmas story, so it has a religious meaning. A news report says that the stars are most common in the 2 Godavari districts |
| `new-year-c` | The plan has no drawing idea for this day, and no reader gave one. That people cut a cake is from the knowledge of the designer. One news report tells of the sale of cakes in the night |

The 3 open doubts of `dasara-a`. Its sheet has one row for each:

1. A news report of 2026 says that people were concerned that bird catchers could harm the birds in the season of the festival.
2. The bird is an animal. The drawing is a side view with no expression and no pose of a character. Thus it also obeys rule 4 of [Motifs](../motifs.md#which-motif-a-language-gets). That rule is against an animal as a character, and it is a rule for the motif of a language.
3. The custom of the bird is a custom of Telangana. Dasara is in the list for 2 states: Andhra Pradesh and Telangana.

### Culture note: Sankranti (draft)

This is the one note that the mockups draw in full. It shows the form of a note. It is not verified. The texts of the app are the texts of the records in `content/te/`, not the texts of this table.

| Part | Draft text |
| --- | --- |
| Kicker | Culture note · Festival · January |
| What it is | "Sankranti is a harvest festival in the middle of January. Many Telugu families celebrate it for 3 days." "People draw a muggu in front of the door. A muggu is a pattern of dots and lines, made with rice flour." "Families come home, cook festival food and fly kites." |
| What people say | సంక్రాంతి శుభాకాంక్షలు (sankranti shubhaakaankshalu): "Best wishes for Sankranti" |
| Words for the festival | పండుగ (panduga, festival). ముగ్గు (muggu, pattern in front of the door). గాలిపటం (gaalipatam, kite). కుటుంబం (kutumbam, family) |
| Sentence of the notice | "Many Telugu families celebrate the harvest today. That is why the app has a muggu today." |

The sentence of the notice names the muggu, because the Sankranti skin now draws a muggu. The mockups have "kites" in this sentence.

Each of these words has a record in `content/te` now: the 8 festival names, పండుగ, ముగ్గు, గాలిపటం, కుటుంబం, దీపం and శుభాకాంక్షలు. The 2 greetings సంక్రాంతి శుభాకాంక్షలు and దీపావళి శుభాకాంక్షలు are example records. No native speaker has verified a festival record.

### Notes for the native speaker

The questions that go to a reader are in the plan (its section 7) and in the festival batches. These notes are the first questions of the designer.

1. Is each festival of the list right for the app? Which candidates must be in it?
2. Is each name and each romanization the usual one?
3. Is "Ramzan" the name that Telugu-speaking Muslim families use?
4. Is the drawing of each of the 8 skins a thing that Telugu families from more than one region know as a sign of the festival? A festival batch asks this question for one skin at a time: each drawing sheet has a row about regions ([How a reader sees a drawing](../../../design/OtherTongue-cdta.34/README.md#how-a-reader-sees-a-drawing)). Is the marigold of the lesson end a thing that Telugu families from more than one region and faith name as theirs (bead OtherTongue-cdta.76)?
5. Is the text of the Sankranti note true for more than one region?
