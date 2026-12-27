# Telugu skin

Telugu is the first language skin, and it is complete. A new skin has the same sections ([Add a language](../add-a-language.md)).

**Not native-verified.** Each Telugu word, each festival name, each greeting, the festival list and each culture note in this file is a draft. No native speaker has verified it. The motif and the letter are a proposal of the designer. A native speaker confirms each before it ships. There is a named exception. On 2026-12-25 (local date) the human decided that 3 parts ship unconfirmed. The parts are the marigold of the lesson end, the small marigold in the result "Right" and the letter అ in each of its places. The words of the human were "Ship it unconfirmed", "Yes, all ship (Recommended)" and "Yes, ship all 3 (Recommended)". On 2026-12-26 (local date) the human added 4 uses of the marigold in stage 2. The first 3 are the day chip, the "Today" card and the note "New: days practiced". The words of the human were "Yes, ship it". The fourth use is the day line at an end. The words of the human were "Yes, I agree with the recommendation to include the marigold." No native speaker has confirmed the marigold or the letter. Bead OtherTongue-cdta.76 gets the confirmation ([the exception](../motifs.md#named-exception-the-telugu-skin)).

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
| Festival skins drawn | `sankranti`, `deepavali` |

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

**Draft. Not native-verified.** The list, each name, each greeting and each note are a proposal for the native speaker ([Festivals](../festivals.md)). The mockups draw this list only to show the pages.

### Proposed list

| Festival | Telugu (draft) | Romanization | When | Why it is in the proposal | Decoration |
| --- | --- | --- | --- | --- | --- |
| Sankranti | సంక్రాంతి | sankranti | Middle of January | Harvest festival of many Telugu families | Drawn: kites |
| Ugadi | ఉగాది | ugadi | March or April | Telugu New Year | Not drawn. Idea: mango leaves, neem flowers |
| Ramzan | రంజాన్ | ramzan | The date follows the moon | Telugu-speaking Muslim families | Not drawn. Idea: a crescent and lamps |
| Bathukamma | బతుకమ్మ | bathukamma | September or October | The flower festival of Telangana | Not drawn. Idea: a stack of flowers |
| Deepavali | దీపావళి | deepavali | October or November | Festival of lights | Drawn: lamps |
| Christmas | క్రిస్మస్ | christmas | 25 December | Telugu-speaking Christian families | Not drawn. Idea: a paper star lamp |

Candidates that are not in the list, for the native speaker to judge: Dasara, Vinayaka Chavithi, Sri Rama Navami, Bonalu, Bakrid.

### Colors of the 2 drawn skins

A script made this table from the values of the mockup.

| Festival skin | Token | Light | Dark |
| --- | --- | --- | --- |
| `sankranti` | `--f-color-1` | `#E9A100` | `#FFC233` |
| `sankranti` | `--f-color-2` | `#2E7D32` | `#81C784` |
| `sankranti` | `--f-color-3` | `#C2185B` | `#FF8FB6` |
| `deepavali` | `--f-color-1` | `#E08A00` | `#FFC233` |
| `deepavali` | `--f-color-2` | `#4B3BAE` | `#B7ACFF` |
| `deepavali` | `--f-color-3` | `#A5451F` | `#F0946C` |

### Drawings of the 2 drawn skins

| Skin | `f-motif-card` | `f-motif-badge` | `f-motif-tile` |
| --- | --- | --- | --- |
| `sankranti` | 2 kites with their strings | A small kite | Kites |
| `deepavali` | Lamps | A small lamp | Lamps |

The mockups also name a mango-leaf garland and a muggu for Sankranti. Option B has no slot for them.

### Culture note: Sankranti (draft)

This is the one note that the mockups draw in full. It shows the form of a note. It is not verified.

| Part | Draft text |
| --- | --- |
| Kicker | Culture note · Festival · January |
| What it is | "Sankranti is a harvest festival in the middle of January. Many Telugu families celebrate it for 3 days." "People draw a muggu in front of the door. A muggu is a pattern of dots and lines, made with rice flour." "Families come home, cook festival food and fly kites." |
| What people say | సంక్రాంతి శుభాకాంక్షలు (sankranti shubhaakaankshalu): "Best wishes for Sankranti" |
| Words for the festival | పండుగ (panduga, festival). ముగ్గు (muggu, pattern in front of the door). గాలిపటం (gaalipatam, kite). కుటుంబం (kutumbam, family) |
| Sentence of the notice | "Many Telugu families celebrate the harvest today. That is why the app has kites today." |

Of these words, కుటుంబం and శుభాకాంక్షలు are in `content/te`. The others are drafts that are not in the content: each festival name, పండుగ, ముగ్గు, గాలిపటం, దీపం, and the 2 greetings సంక్రాంతి శుభాకాంక్షలు and దీపావళి శుభాకాంక్షలు.

### Notes for the native speaker

1. Is each festival of the list right for the app? Which candidates must be in it?
2. Is each name and each romanization the usual one?
3. Is "Ramzan" the name that Telugu-speaking Muslim families use?
4. Are kites, lamps and a marigold things that Telugu families from more than one region and faith name as theirs?
5. Is the text of the Sankranti note true for more than one region?
