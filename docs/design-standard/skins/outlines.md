# Outlines of 4 more skins

This file works through a language skin for Hindi, Tamil, Japanese and Spanish. The purpose is to show that the standard holds for other scripts, and to show the work that a new language needs. The check list is in [Add a language](../add-a-language.md).

**Each outline is a placeholder.** No native speaker checked a word, a letter, a motif or a color choice in this file. The words are sample text of the mockups. The human has not decided on a second language ([D17](../changing-the-standard.md#open-decisions)). The designer selected these 4 languages because each one stresses a different part of the design.

| Language | What it stresses |
| --- | --- |
| Hindi | A head line that joins the letters, and tall conjuncts |
| Tamil | Long words, and wide clusters |
| Japanese | 3 scripts, no spaces, a helper above the line |
| Spanish | No new script |

## Facts of the 4 outlines

| Part | Hindi | Tamil | Japanese | Spanish |
| --- | --- | --- | --- | --- |
| Skin id | `hi` | `ta` | `ja` | `es` |
| Name in its own script | हिन्दी | தமிழ் | 日本語 | español |
| Main hue `h1` | 236 | 180 | 272 | 208 |
| Second hue `h2` | 24 | 338 | 192 | 18 |
| `sL`, `sD` | 62, 100 | 82, 52 | 62, 100 | 80, 92 |
| Places | Learn, Script, Dictionary, You | Learn, Script, Dictionary, You | Learn, Writing, Dictionary, You | Learn, Dictionary, You |
| Tile columns on a phone | 2 | 1 | 1 | 2 |
| Helpers | Romanization, English, Sound | Romanization, English, Sound | Furigana, Romaji, English, Sound | English, Sound |
| On-screen keys | Not drawn | Not drawn | None: the input method of the device | A short row: á é í ó ú ü ñ ¿ ¡ |
| Letter (`s-motif-letter`) | अ | அ | あ | ñ |
| Lesson-end drawing | Placeholder | Placeholder | Placeholder | Placeholder |

## Script type

| Token | Hindi | Tamil | Japanese | Spanish |
| --- | --- | --- | --- | --- |
| `--s-script-font` | Device fonts | Device fonts | Device fonts | `--c-type-font` |
| `--s-script-scale` | 1 | 0.85 | 0.75 | 1 |
| `--s-script-size-min` | 1.375rem (22 px) | 1.375rem (22 px) | 1.5rem (24 px) | 1.25rem (20 px) |
| `--s-script-leading` | 1.7 | 1.75 | 2 | 1.4 |
| `--s-script-cluster` | 1.05 | 1.35 | 1.12 | 0.75 |

"Device fonts" is a stack of font names that a device can have. The mockups have these stacks:

| Language | Device font stack of the mockups |
| --- | --- |
| Hindi | `'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Devanagari', 'Devanagari Sangam MN', 'Mangal', sans-serif` |
| Tamil | `'Noto Sans Tamil', 'Nirmala UI', 'Tamil Sangam MN', 'Latha', sans-serif` |
| Japanese | `'Noto Sans JP', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic UI', 'Yu Gothic', 'Meiryo', sans-serif` |

The designer measured the cluster widths with the device fonts of one Windows computer. A real skin measures each value with its real font ([Add a language](../add-a-language.md#script-type)). The font of each language is open: [A4](../changing-the-standard.md#open-decisions).

## Palettes

The recipe made these 4 palettes from the inputs above. They are the expected output of [the recipe](../color/recipe.md): code that gives each value of this table again is the recipe. A script made the table with the recipe code of the mockup generator and the test of [step 13](../color/recipe.md#the-edge-color). The mockups name 19 of these colors for each palette. They have the same values, with one difference: `--s-color-line` of Tamil and of Spanish in the light theme. The 2 colors of a drawing and the 3 shadow colors come from steps 17 to 21 of the recipe.

| Token | Hindi light | Hindi dark | Tamil light | Tamil dark | Japanese light | Japanese dark | Spanish light | Spanish dark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `--s-color-bg` | `#F8F8FF` | `#0F1021` | `#F8FFFF` | `#0F2121` | `#FCF8FF` | `#190F21` | `#F8FCFF` | `#0F1921` |
| `--s-color-surface` | `#E9EAFA` | `#171930` | `#E9FAFA` | `#173030` | `#F2E9FA` | `#251730` | `#E9F2FA` | `#172530` |
| `--s-color-card` | `#FFFFFF` | `#1D1F3B` | `#FFFFFF` | `#1D3B3B` | `#FFFFFF` | `#2D1D3B` | `#FFFFFF` | `#1D2D3B` |
| `--s-color-text` | `#121430` | `#F3F4FF` | `#123030` | `#F3FFFF` | `#221230` | `#F9F3FF` | `#122230` | `#F3F9FF` |
| `--s-color-text-muted` | `#505371` | `#BDBFDB` | `#486565` | `#BDDBDB` | `#625071` | `#CDBDDB` | `#506271` | `#BDCDDB` |
| `--s-color-line` | `#7C7E98` | `#8789AB` | `#698686` | `#87ABAB` | `#8B7C98` | `#9A87AB` | `#738391` | `#879AAB` |
| `--s-color-line-soft` | `#D2D4F1` | `#2E3055` | `#D2F1F1` | `#2E5555` | `#E3D2F1` | `#422E55` | `#D2E3F1` | `#2E4255` |
| `--s-color-accent` | `#2F39C6` | `#7A83FF` | `#0C7D7D` | `#9ADFDF` | `#7F2FC6` | `#C17AFF` | `#1673C5` | `#80C1FA` |
| `--s-color-on-accent` | `#FFFFFF` | `#070A34` | `#FFFFFF` | `#073434` | `#FFFFFF` | `#1F0734` | `#FFFFFF` | `#071F34` |
| `--s-color-accent-text` | `#2A34C0` | `#949BFF` | `#0A7575` | `#AAE4E4` | `#7A2AC0` | `#CB8FFF` | `#1269B5` | `#93CAFB` |
| `--s-color-accent-soft` | `#E1E3FC` | `#212454` | `#E1FCFC` | `#215454` | `#F0E1FC` | `#3C2154` | `#E1F0FC` | `#213C54` |
| `--s-color-track` | `#CFD1EA` | `#343763` | `#CFEAEA` | `#346363` | `#DDCFEA` | `#4D3463` | `#CFDDEA` | `#344D63` |
| `--s-color-second` | `#AE5113` | `#DA9262` | `#C11554` | `#E48BAC` | `#10758E` | `#62C2DA` | `#C14915` | `#DA8662` |
| `--s-color-second-soft` | `#F4E4D9` | `#422513` | `#F4D9E3` | `#421324` | `#D9EFF4` | `#133842` | `#F4E1D9` | `#422113` |
| `--s-color-deco` | `#FFC233` | `#FFCB52` | `#FFC233` | `#FFCB52` | `#FFC233` | `#FFCB52` | `#FFC233` | `#FFCB52` |
| `--s-color-deco-2` | `#F59E0B` | `#F59E0B` | `#F59E0B` | `#F59E0B` | `#F59E0B` | `#F59E0B` | `#F59E0B` | `#F59E0B` |
| `--s-color-deco-line` | `#B45309` | `#7A4A00` | `#B45309` | `#7A4A00` | `#B45309` | `#7A4A00` | `#B45309` | `#7A4A00` |
| `--s-color-deco-soft` | `#FFEDBF` | `#4A3508` | `#FFEDBF` | `#4A3508` | `#FFEDBF` | `#4A3508` | `#FFEDBF` | `#4A3508` |
| `--s-color-key-fn` | `#D5D7F1` | `#2E3055` | `#D5F1F1` | `#2E5555` | `#E4D5F1` | `#422E55` | `#D5E4F1` | `#2E4255` |
| `--s-color-accent-faint` | `#5059CF` | `#6870DF` | `#168282` | `#82C4C4` | `#9350CF` | `#A768DF` | `#1F79C7` | `#6DA7DA` |
| `--s-color-second-faint` | `#B25B21` | `#BA7D58` | `#CA3A6F` | `#C27A96` | `#1E7D95` | `#56A5BC` | `#C3501E` | `#BA7558` |
| `--s-color-shadow` | `#0000000A` | `#00000040` | `#0000000A` | `#00000040` | `#0000000A` | `#00000040` | `#0000000A` | `#00000040` |
| `--s-color-shadow-2` | `#2F39C61F` | `#0000004D` | `#0C7D7D1F` | `#0000004D` | `#7F2FC61F` | `#0000004D` | `#1673C51F` | `#0000004D` |
| `--s-color-shadow-3` | `#2F39C642` | `#00000000` | `#0C7D7D42` | `#00000000` | `#7F2FC642` | `#00000000` | `#1673C542` | `#00000000` |

Each palette passes the pair list. The lowest ratios are in [the recipe chapter](../color/recipe.md#inputs-and-results-of-the-5-palettes).

What the 4 palettes show:

1. The usable band of hue is small. The main hues of Hindi (236) and Spanish (208) are 28 degrees apart, and a person can tell only 5 or 6 hues apart in the band. Thus the name of the language is always in words ([The active language](../layout-navigation.md#the-active-language)).
2. The second hue of the Tamil sample is 338, the main hue of Telugu. A hue is not reserved for one language.
3. In the light theme, the drawing on the next-lesson card is weak in each sample: 4% to 6% on one card or on the 2 cards ([L1](../changing-the-standard.md#open-decisions)). A person must judge the letter on those cards before such a palette ships.
4. The mockups gave each sample its own focus color. The standard has one core focus color ([Color](../color/README.md#the-focus-color-is-core)).

## Hindi

**Stress point: the head line and tall conjuncts.** The head line joins the letters of a word, and marks go above and below it. The risk is a cut mark.

| Part | Outline |
| --- | --- |
| Line height | 1.7. No box that holds script text has a fixed height or hides its overflow |
| Tiles | 2 columns. Hindi clusters are narrow. A tile, a chip and the next-lesson card take their height from the text |
| Sample words of the mockups | नमस्ते (namaste, hello). माँ (maa, mother). पानी (paani, water). धन्यवाद (dhanyavaad, thank you). छुट्टी (chhutti, day off) |
| Check of the mockups | छुट्टी and धन्यवाद have no cut part in a tile and on the next-lesson card |
| Script place | "Script", with the letters of Devanagari |
| Keys | Not drawn. A full panel needs its own design and spec, as Telugu has |

A design bead for Hindi must add: the font decision, the keys, the romanization that people type, the motif and the festival list. Hindi is the easiest of the 4 for this design: no component and no template changes.

## Tamil

**Stress point: long words.** Tamil joins words, and one word can have 8 clusters or more.

| Part | Outline |
| --- | --- |
| Size | The size factor is 0.85, and the fit rule does the rest |
| Tiles | 1 column on a phone. A long word does not fit a tile of half the width. The winding path shows only on a wide screen |
| Sample words of the mockups | வணக்கம் (vanakkam, hello). அம்மா (amma, mother). தண்ணீர் (thanneer, water). நன்றி (nandri, thank you). எப்படி இருக்கிறீர்கள்? (eppadi irukkireergal?, How are you? (polite)) |
| Large word | இருக்கிறீர்கள் has 8 clusters. The large word of a step takes a smaller size, and the phrase uses 2 lines of whole words |
| A word wider than its box | At the smallest size, the box scrolls sideways for that word only ([wrap rule](../type.md#the-wrap-rule)). The mockups have no such word |

A design bead for Tamil must add: the font decision, the keys, the romanization, the motif and the festival list. It must test the fit rule with the longest words of the real content.

## Japanese

**Stress point: 3 scripts, no spaces, and a helper above the line.**

| Part | Outline |
| --- | --- |
| Helpers | "Furigana", "Romaji", "English", "Sound". Furigana is above a kanji (`ruby`). It is a helper, so the learner can hide it. It is the first helper to hide when the learner knows the kana |
| Size of furigana | 14 px or more. It is half of the kanji size only when the kanji is larger than 28 px: `max(0.875rem, 0.5em)` |
| Line height | 2, because the furigana needs room above the line. A tile or a row is taller than in Telugu |
| Smallest size | 24 px. The glyphs are dense |
| Line breaks | Japanese has no spaces. The content marks the words, and a line breaks only between marked words |
| Tiles | 1 column on a phone. A tile holds 4 wide glyphs at most |
| Script place | "Writing". It holds hiragana, katakana and kanji |
| Sample words of the mockups | こんにちは (konnichiwa, hello). お母さん (okaasan, mother). 水 (mizu, water). ありがとう (arigatou, thank you). コーヒー (koohii, coffee) |

**Not in this version.** A design bead for Japanese must add these parts, and each is an extension of the standard:

1. A second level in the place "Writing" for the 3 scripts. Telugu does not need it.
2. A typed answer with the input method of the device. The standard has no component for it.
3. A test of `ruby` with NVDA, VoiceOver and TalkBack. Some screen readers say the kanji and the furigana, and some say only one of them.

## Spanish

**Stress point: no new script.** The Script place, the helper "Romanization" and the full keyboard panel go away.

| Part | Outline |
| --- | --- |
| Places | 3: Learn, Dictionary, You. The bar is still a bar |
| Helpers | "English", "Sound" |
| Script type | The text of the language uses the UI font. Its smallest size is 20 px, so it is still larger than the helper below it |
| Tiles | 2 columns |
| Typed answer | The keyboard of the device, and a row of 9 keys for the letters that an English keyboard does not have. Each key is `--c-size-target` high. The hint says: "Use the keyboard of your device. The keys at the bottom add the letters with accents." |
| Letter | ñ in the mockups. A placeholder |
| Sample words of the mockups | hola (hello). mamá (mom). agua (water). gracias (thank you). ¿Cómo estás? (How are you? (to a friend)) |

Points for a design bead:

1. A language that many countries share gets a motif that does not belong to one country only ([Motifs](../motifs.md#which-motif-a-language-gets)).
2. A page for pronunciation (rr, ñ, the 2 sounds of c and g) can later take the place of the script. Then the place is "Sounds". This is a content decision.

## What the outlines prove, and what they do not

1. No outline needs a new component, a new template or a change of a core token. Each uses the 5 script values, the column count, the helper list and the place list.
2. The winding path with 2 columns is lost on a phone for Tamil and Japanese. The standard accepts this.
3. Japanese needs 2 extensions of the standard before it can be built.
4. The outlines do not prove that a native speaker accepts a motif, a letter or a hue. They do not prove a line height with a real font.
5. Right to left is not in an outline. It is [not in this version](../layout-navigation.md#not-in-this-version).
