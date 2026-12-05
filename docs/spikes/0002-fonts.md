# Spike 0002: Telugu fonts

- **Bead:** OtherTongue-iq3.8
- **Status:** Desk research done. Visual check by the human is still to do.
- **Date:** 2026-12-05

## Limits of this spike

The agent that wrote this report cannot see rendered output. Shaping judgments below come from the font metadata, the Google Fonts catalogue and general knowledge. They are **not** eye-checked. The human must open `spikes/fonts/test-sheet.html` and check the conjuncts by eye. The sheet has a light/dark toggle and a size slider.

The test sheet loads fonts from Google Fonts. This is allowed in the spike page only. The app must self-host its fonts. No font file is in the repository.

## What was verified

- **Licence:** each font's `METADATA.pb` in the `google/fonts` GitHub repository (`ofl/<family>/METADATA.pb`) lists `license: "OFL"`. This is the SIL Open Font Licence 1.1. It allows use, embedding, redistribution and subsetting. It does not allow selling the font file alone. A subset may need a different name if it uses a Reserved Font Name. **Not verified:** each family's own `OFL.txt` for Reserved Font Names. Check this before you ship a subset.
- **Variable axes:** read from the same `METADATA.pb` files.
- **WOFF2 size:** the Content-Length of the Telugu-range file that the Google Fonts CSS API gave to a Chrome user agent on 2026-12-05. This is the Google subset for the Telugu Unicode range, regular weight. Sizes for the variable fonts are for the default request (one file, `css2?family=<name>`). Size of a full variable file with all weights is **not verified**.

## Candidates

| Font | Designer | Class | Licence | WOFF2 (Telugu subset) | Variable | Look and purpose |
|---|---|---|---|---|---|---|
| Noto Sans Telugu | Google | Sans | OFL | 35.8 KB | Yes (wght 100-900, wdth 62.5-100) | Neutral, plain. Built for wide coverage and shaping. UI and reading. |
| Noto Serif Telugu | Google | Serif | OFL | 35.7 KB | Yes (wght 100-900) | Calm book text. Long reading. |
| Anek Telugu | Ek Type | Sans | OFL | 55.9 KB | Yes (wght 100-800, wdth 75-125) | Modern, geometric. Good for headings and UI. |
| Hind Guntur | Indian Type Foundry | Sans | OFL | 71.5 KB | No (static weights) | Clean UI sans. |
| Mandali | P. K. Guttula | Sans | OFL | 135.6 KB | No | Friendly, print-like body text. |
| Gurajada | P. K. Guttula | Sans | OFL | 91.0 KB | No | Sans with stroke contrast. |
| NTR | P. K. Guttula | Sans | OFL | 93.1 KB | No | Bold and compact. Resembles film title and poster lettering. |
| Ramabhadra | P. K. Guttula | Sans | OFL | 136.5 KB | No | Light, newspaper-like sans. |
| Suravaram | P. K. Guttula | Serif | OFL | 69.4 KB | No | Newspaper-style serif. |
| Sree Krushnadevaraya | P. K. Guttula | Serif | OFL | 103.2 KB | No | Calligraphic serif. Book and title look. |
| Ramaraja | A. A. Darbha | Serif | OFL | 142.7 KB | No | Heavy serif. Headline look. |
| Peddana | A. A. Darbha | Serif | OFL | 159.8 KB | No | Traditional book serif. |
| Timmana | A. A. Darbha | Sans | OFL | 171.0 KB | No | Brush-like sans. Signage look. |
| Tenali Ramakrishna | A. A. Darbha | Sans | OFL | 153.4 KB | No | Bold sans. Signage look. |
| Ponnala | A. A. Darbha | Display | OFL | 107.5 KB | No | Display face. Poster look. |
| Lakki Reddy | A. A. Darbha | Handwriting | OFL | 106.7 KB | No | Handwriting-like. |
| Gidugu, Mallanna, Dhurjati | P. K. Guttula | Sans | OFL | 84.2 / 123.4 / 184.0 KB | No | General print sans. Little extra value over the fonts above. |
| Chathura | Appaji Ambarisha Darbha | Display, geometric | OFL | 35.0 KB (ExtraBold 800) | No (5 static weights: 100, 300, 400, 700, 800) | Square, blocky letterforms at ExtraBold. Matches the blocky style of many film title cards and posters. |
| Ravi Prakash | Appaji Ambarisha Darbha | Display | OFL | 78.2 KB | No | Heavy title face. Film titles and posters. |

The test sheet renders 21 families (Chathura and Ravi Prakash added after human review). The sheet has no font named "real-world" by official label. The "real-world" tag in the table is the author's guess from the Google category and the font name. **Not verified:** how close each font is to real signage, posters or newspapers. The human must judge this by eye. A native speaker or a Telugu designer should confirm.

## Shaping problems seen

No problem was seen directly (see "Limits"). Documented risks:

1. **Old fonts with legacy glyph sets.** The Guttula and Darbha families (Mandali, NTR, Ramabhadra, Suravaram, Peddana, Timmana, and others) date from the 2010-2012 Google Fonts Telugu push. Their OpenType shaping tables are older than the Noto fonts. Rare conjuncts (three-consonant stacks such as స్త్ర, or క్ష with a vowel sign) are the most likely failure. The test sheet has a row for these. **Not verified.**
2. **Vowel sign clearance at small size.** Tall signs (ై, ొ, ో, ౌ) can touch the line above in tight line-height. Use a line height of 1.8 or more for Telugu.
3. **Ligature fallback.** If a font lacks a conjunct, the browser shows a visible virama. This is hard for a learner to read. The sheet shows this as a gap or a ్ mark.
4. **Seed data note, not a font issue.** `content/seed/raw/Relationships.md` has `మెుగుడు` (uses ె + ు for the vowel). The usual spelling is `మొగుడు` (ొ). This looks like a typo from keyboard entry. The same file has `కోడుకు` (usual: `కొడుకు`) and `కోడులు` (usual: `కోడలు`). A native speaker must check. The test sheet uses the words as written.
5. Variable Noto fonts: browsers handle them well. **Not verified:** any rendering fault in Safari for the `wdth` axis.

## Recommendation

**Primary font: Noto Sans Telugu (variable, weight axis only).**
- Smallest Telugu file in the group (about 36 KB for the default request).
- Variable weights give regular, medium and bold from one file.
- Widest platform and tool support. It is the most-tested Telugu shaping in the group.
- Pair with **Noto Serif Telugu** only if a long-reading mode is wanted later. It is optional.
- Fall back to Anek Telugu if the human finds Noto Sans too plain after the eye check.

**Real-world fonts (3 to 4), loaded only in lessons that use them:**
1. **NTR** for film titles and poster lettering.
2. **Timmana** or **Tenali Ramakrishna** for signage (pick one after the eye check).
3. **Suravaram** for newspaper text.
4. **Lakki Reddy** for handwriting-like text.
5. **Chathura ExtraBold (800)** for blocky film titles and title cards. Added after human review: many films use square, geometric title lettering (example: ఆత్రేయ in a blocky poster face). Ship only the 800 weight.
   - **Size:** Chathura looks much smaller than the other fonts at the same `font-size` (small body height). The human confirmed this after review. Scale it up so it stays readable:
     - In its `@font-face`, set `size-adjust` (start near 130 % and tune by eye against Noto Sans Telugu). This scales the font everywhere it is used, with no per-component code.
     - Use Chathura for titles and short words only, never for body text. Set a minimum rendered size (for example 1.5rem after adjustment) in the lesson style.
     - Add a check in the font CI test: compare the rendered height of a test word in Chathura with Noto Sans Telugu, and fail if it is more than 15 % smaller.

Total extra weight is about 0.45 MB if all five are shipped. Each loads only when a lesson needs it.

**Self-hosting and subsetting (offline PWA):**
1. Download the TTF from the `google/fonts` repository. Check each `OFL.txt` for Reserved Font Names.
2. Subset with `pyftsubset` (fonttools) or `glyphhanger`. Keep: Telugu block U+0C00-0C7F, ZWJ/ZWNJ (U+200C-200D), Basic Latin, U+25CC (dotted circle), and punctuation. **Keep the OpenType layout features** (`--layout-features='*'`) or the conjuncts will break. Do not drop `pres`, `blws`, `abvs`, `psts`, `half`, `vatu`, `akhn`, `rphf`, `locl`.
3. Output WOFF2. Check the subset size against the table above.
4. Serve from the app origin. Add the files to the service worker precache for the primary font. Cache the real-world fonts on first use in a lesson, and add them to the content pack so they work offline.
5. Use `font-display: swap`, `lang="te"` on all Telugu text, and a system fallback of `Noto Sans Telugu, "Nirmala UI", "Gautami", sans-serif`. Do not call Google Fonts at run time. This keeps the app private and offline.
6. Add a CI test that renders the test words with the subset and compares them with the full font. This catches lost conjuncts.

## Human review (2026-12-05)

- The human agrees with the recommendation.
- The conjunct rows look right in Noto Sans Telugu and in the real-world fonts.
- The human confirmed Chathura ExtraBold fits as the geometric face, and noted that it renders smaller than the others. See the size notes in the recommendation.
- The human asked for a blocky display face, as used on film posters and title cards. Chathura ExtraBold and Ravi Prakash were added to the test sheet (with the word ఆత్రేయ). Chathura ExtraBold is the closest open-licence match for square, geometric title lettering. Licences checked in `google/fonts` METADATA.pb (both OFL); sizes are the Google Telugu-subset WOFF2 Content-Length.

## Questions for the human

1. Open `spikes/fonts/test-sheet.html` in light and dark mode. Do the conjunct rows look right in Noto Sans Telugu? Do they look right in the four real-world fonts?
2. Do the real-world fonts look like what you see on signs and posters? Do you want other fonts?
