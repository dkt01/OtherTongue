# ADR-0003: Telugu fonts

- **Status:** Accepted (2026-12-05)
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); architect-frontend
- **Bead:** OtherTongue-iq3.23

## Context

Other Tongue shows Telugu text on every screen. The font must shape Telugu correctly: conjuncts, vowel signs, virama and rare three-consonant stacks (for example స్త్ర). If a font does not have a conjunct, the browser shows a visible virama (్). A learner cannot read this easily.

Other forces:

- **Offline first.** The app must show Telugu text with no network. See [ADR-0002](0002-offline-storage-and-sync.md).
- **Privacy.** The app must not call a third-party font service at run time.
- **Low-power phones.** Font bytes add to the first load.
- **Real-world reading.** Learners must read Telugu as it appears on posters, signs, newspapers and handwriting, not only in one clean UI font.
- **Licences.** The project is open source. Each font must allow embedding, self-hosting and subsetting.

[Spike 0002](../spikes/0002-fonts.md) (bead OtherTongue-iq3.8) compared 21 OFL Telugu families. The agent could not see rendered output. The human checked the test sheet (`spikes/fonts/test-sheet.html`) by eye on 2026-12-05. The human agreed with the recommendation. The human found that the conjunct rows look right in Noto Sans Telugu and in the real-world fonts. The human then asked for a blocky display face for film titles. The spike added Chathura ExtraBold for this. The spike notes do not say if the conjunct check included Chathura (Q7).

## Decision

Use **Noto Sans Telugu**, self-hosted and subset with all OpenType layout features kept, as the primary font. Use five **real-world lesson fonts** (NTR, Timmana, Suravaram, Lakki Reddy, Chathura 800) only in the lessons that use them.

### Sources of each decision

"Review" means the review panel of this ADR asked for it (PR #21, run 1).

| # | Decision | Source |
|---|---|---|
| D1 | Primary font: Noto Sans Telugu, self-hosted, subset, layout features kept | Human decision, 2026-12-05 (project memory `fonts-decided-human-2026-12-05-primary-noto`; `bd memories fonts`); [spike 0002](../spikes/0002-fonts.md), "Recommendation" and "Human review" |
| D2 | Real-world lesson fonts: NTR (posters), Timmana (signage), Suravaram (newspaper), Lakki Reddy (handwriting), Chathura 800 (blocky film titles) | Human decision, 2026-12-05 (same memory); Timmana chosen for signage (Q1, 2026-12-05); [spike 0002](../spikes/0002-fonts.md), "Human review" |
| D3 | Chathura renders small. Scale it up with `size-adjust`. | Human confirmed the small size; [spike 0002](../spikes/0002-fonts.md), "Recommendation", item 5 |
| D4 | Variable font with the weight axis only; subset ranges and features; WOFF2; caching; fallback stack; `font-display: swap`; line height; CI checks (sections below) | [Spike 0002](../spikes/0002-fonts.md), "Recommendation" and "Self-hosting and subsetting" |
| D5 | The subset includes U+25CC, U+200C and U+200D | [Keyboard spec](../specs/keyboard.md) section 8.3; [spike 0002](../spikes/0002-fonts.md) |
| D6 | OFL 1.1 compliance: licence files, kept name records, Reserved Font Name result | Review (legal-privacy), Reserved Font Name check of 2026-12-05 |
| D7 | Pinned source commit, recorded font hashes, CSP `font-src 'self'` | Review (security) |

### Primary font

| Item | Decision |
|---|---|
| Family | Noto Sans Telugu (Google), OFL 1.1 |
| Axes | Variable, weight axis only (wght 400-700). Regular, medium and bold come from one file. Changed on 2026-12-07 (human decision, bead OtherTongue-uei.12): limit the weights to 400-700, not 100-900, to cut the file from 142 KB to 76 KB. Remove the `wdth` axis. The app does not need it, and the spike did not verify `wdth` in Safari. |
| Size | The subset is 76,176 bytes of WOFF2: weight 400-700, with Basic Latin and punctuation (measured on 2026-12-07, bead OtherTongue-uei.12). Spike 0002 gave about 36 KB, for the Google Telugu subset of a static regular instance. |
| Use | All Telugu text in the UI, lessons, dictionary and keyboard |
| Delivery | Served from the app origin. In the Workbox precache, so it works offline after the first visit. |

### Real-world lesson fonts

| Font | Purpose | WOFF2 (Google Telugu subset, spike 0002) |
|---|---|---|
| NTR | Film titles and poster lettering | 93.1 KB |
| Timmana | Signage | 171.0 KB |
| Suravaram | Newspaper text | 69.4 KB |
| Lakki Reddy | Handwriting-like text | 106.7 KB |
| Chathura, ExtraBold 800 only | Blocky film titles and title cards | 35.0 KB |

All five together are about 0.48 MB. Rules:

1. Load a real-world font only in a lesson that uses it. Never load one in the app shell.
2. Ship each real-world font with the content pack of the lesson that uses it, so the lesson works offline. The pack manifest lists the font file with its size and SHA-256 ([ADR-0002](0002-offline-storage-and-sync.md), "Content packs"). See Q3 for where the file is stored.
3. If a real-world font is not available, show the text in the primary font stack.
4. Use real-world fonts for lesson examples only. Do not use them for UI text, instructions or body text.

### Chathura size

Chathura has a small body height. At the same `font-size`, it looks much smaller than Noto Sans Telugu.

1. Set `size-adjust` in the Chathura `@font-face` rule. Start near 130 %. Tune it by eye against Noto Sans Telugu. This scales Chathura everywhere, with no code in each component.
2. Use Chathura only for titles and short words. Never use it for body text.
3. Set a minimum rendered size of 1.5rem (after the adjustment) in the lesson style.
4. Add a CI check. It renders a test word in Chathura and in Noto Sans Telugu. It fails if the Chathura word is more than 15 % smaller.

### Licences (OFL 1.1)

All seven families use the SIL Open Font Licence 1.1. The licence lets the project use, embed, subset and redistribute the fonts. The licence has five conditions:

1. Do not sell a font file by itself.
2. Include the copyright notice and the licence with every copy of the font. This applies to a subset too.
3. Do not use a Reserved Font Name for a changed version. A subset is a changed version.
4. Do not use the names of the copyright holders or the authors to promote, endorse or advertise a changed version, unless they give written permission.
5. A changed version stays under OFL 1.1.

Reserved Font Name check (legal-privacy, 2026-12-05). The links go to the `main` branch for reading. The project ships the `OFL.txt` from the pinned commit (see "Subsetting").

| Family | Reserved Font Names | OFL.txt |
|---|---|---|
| Noto Sans Telugu | None | [ofl/notosanstelugu/OFL.txt](https://github.com/google/fonts/blob/main/ofl/notosanstelugu/OFL.txt) |
| Lakki Reddy | None | [ofl/lakkireddy/OFL.txt](https://github.com/google/fonts/blob/main/ofl/lakkireddy/OFL.txt) |
| Chathura | None | [ofl/chathura/OFL.txt](https://github.com/google/fonts/blob/main/ofl/chathura/OFL.txt) |
| NTR | Only the names of its Latin source fonts | [ofl/ntr/OFL.txt](https://github.com/google/fonts/blob/main/ofl/ntr/OFL.txt) |
| Timmana | Only the names of its Latin source fonts | [ofl/timmana/OFL.txt](https://github.com/google/fonts/blob/main/ofl/timmana/OFL.txt) |
| Suravaram | Only the names of its Latin source fonts | [ofl/suravaram/OFL.txt](https://github.com/google/fonts/blob/main/ofl/suravaram/OFL.txt) |

No reserved name is the name of a font that the app ships. So the subsets keep their family names. If the subset build ever renames a family, check the reserved names again.

Licence rules for the project:

1. Commit each family's `OFL.txt` from the pinned `google/fonts` commit next to its font files.
2. Add a `NOTICE` file next to the fonts. It says that the fonts use OFL 1.1, and that the project's BSD-3-Clause licence does not cover them.
3. Ship the Noto Sans Telugu licence with the app shell.
4. Ship the licence of each real-world font with every pack that contains that font.
5. Show all font licences on a Licences screen in the app.

### Subsetting

1. Get the TTF files from the `google/fonts` repository. Pin one commit of that repository.
2. Record the commit and the SHA-256 of each source file in the repository.
3. Do not use the Google Fonts CSS API.
4. Subset with `pyftsubset` (fonttools) or `glyphhanger`. Keep these code points:
   - Telugu block U+0C00-0C7F
   - ZWNJ and ZWJ, U+200C-200D
   - Basic Latin
   - Dotted circle U+25CC (the keyboard shows vowel signs on it)
   - Punctuation
5. Keep all OpenType layout features (`--layout-features='*'`). If a feature is dropped, conjuncts break. Never drop `pres`, `blws`, `abvs`, `psts`, `half`, `vatu`, `akhn`, `rphf` or `locl`.
   - Note of 2026-12-07 (bead OtherTongue-uei.12): the Noto Sans Telugu subset has no `locl`, `ccmp` or `mkmk` feature. The build requests all features. In the source font, each lookup of these three needs a glyph that is not in the subset: U+015E or U+015F, or a combining mark in U+0300-0328. So the shaping of the kept characters does not change. This is not permission to drop a feature that acts on a kept character.
6. Keep the name records 0 (copyright), 7 (trademark), 13 (licence description) and 14 (licence URL). Also keep the family and style names (records 1 to 6). With `pyftsubset`, use `--name-IDs=0,1,2,3,4,5,6,7,13,14`.
   - Note of 2026-12-22 (bead OtherTongue-od1): PR 482 proposes this note, and the merge of that PR by the project owner accepts it. A lesson font needs name record 7 only if its source font has it. The source fonts of Lakki Reddy, NTR, Suravaram and Timmana have no record 7, so their subsets have none. The primary font always needs record 7. It also applies to rule 4 of the "CI checks" section.
7. For the variable font, also keep the name records that the `fvar` and `STAT` tables use (256 and higher). The subsetter keeps these names even though they are not in the `--name-IDs` list (`scripts/fonts/subset-noto-sans-telugu.py`). `scripts/fonts/requirements.txt` pins `fonttools`, so the output bytes stay the same.
8. Output WOFF2.
9. Do the same steps for each real-world font.

### CSS and headers

1. Use `font-display: swap` for every `@font-face`.
2. Use this stack for Telugu text: `"Noto Sans Telugu", "Nirmala UI", "Gautami", sans-serif`. See Q5.
3. Put `lang="te"` on every element that contains Telugu text.
4. Set `line-height` to 1.8 or more for Telugu text. Tall vowel signs (ై, ొ, ో, ౌ) can touch the line above in a tighter line height.
5. Do not call Google Fonts or another font service at run time.
6. Send the Content Security Policy directive `font-src 'self'`.

### Text handling

Fonts do not change string rules. Never split a Telugu string by code unit. Use grapheme clusters (`Intl.Segmenter`). The per-language module owns script rules ([plan](../plan.md) section 1, "Language extensibility").

### CI checks

1. Render the test words with the subset and with the full font. Compare them. This finds lost conjuncts.
2. Read the character map of the primary subset. Fail if U+25CC, U+200C or U+200D is missing (bead OtherTongue-6l7.13).
3. Compare the rendered height of Chathura with Noto Sans Telugu (see "Chathura size").
4. Check that each subset keeps name records 0, 13 and 14, and record 7 when its source font has it (note under "Subsetting" rule 6, 2026-12-22).
5. Check that the SHA-256 of each source font matches the recorded value.
6. Check the WOFF2 size of each subset against a budget (see Q4).

## Options considered

### Primary font

| Option | Advantages | Disadvantages |
|---|---|---|
| **Noto Sans Telugu (chosen)** | One of the smallest Telugu files in the group (35.8 KB, static regular; Noto Serif Telugu and Chathura are slightly smaller); variable weight; widest tool support; most-tested shaping; human checked conjuncts | Plain look |
| Anek Telugu | Modern; variable weight and width | 55.9 KB; less tested shaping. Spike fallback if Noto looks too plain. |
| Hind Guntur | Clean UI sans | 71.5 KB; static weights, so more files |
| Noto Serif Telugu | Calm book text | Serif is less clear for UI on small screens. Optional later for a long-reading mode. |
| System fonts only | Zero bytes | Shaping and look change by device. Some devices have no Telugu font. |
| Google Fonts at run time | No build step | Fails offline. Sends user requests to a third party. |

### Blocky title face

| Option | Advantages | Disadvantages |
|---|---|---|
| **Chathura ExtraBold 800 (chosen)** | Closest open-licence match for square, geometric title lettering; small file (35.0 KB) | Small body height; needs `size-adjust` |
| Ravi Prakash | Heavy title face | Less square; 78.2 KB |

### Other real-world candidates

The spike also tested Mandali, Gurajada, Ramabhadra, Sree Krushnadevaraya, Ramaraja, Peddana, Ponnala, Gidugu, Mallanna and Dhurjati. The human did not choose them. They give little extra value over the chosen five, and most are larger.

## Consequences

- **Good:**
  - Telugu text renders the same on all devices, offline, with no third-party request.
  - The primary font is the only font in the first load.
  - Learners see Telugu in five real-world styles.
  - All fonts are OFL 1.1. The project can embed, subset and redistribute them under the conditions above.
- **Bad:**
  - Spike 0002 dates the Guttula and Darbha families, which include the real-world fonts, from 2010-2012. It did not verify the date of each family. These fonts have older shaping tables. Rare conjuncts can fail in them. The human checked the test sheet rows. Check content with rare conjuncts in its lesson font.
  - The build needs a font subsetting step (Python fonttools or glyphhanger) and new CI checks.
  - Chathura needs a size rule and a CI check that other fonts do not need.
  - Each real-world font adds 35 KB to 171 KB to the content pack of a lesson that uses it.
  - Licence files must travel with the fonts.
- **Follow-up:**
  - Bead OtherTongue-uei.12: self-host and subset Noto Sans Telugu.
  - Bead OtherTongue-6l7.13: CI check for U+25CC, U+200C and U+200D.
  - When this ADR is accepted, create these beads:
    - Subset the real-world fonts and package them with content packs.
    - Add the Chathura `size-adjust` and its CI check.
    - Add the render test that compares each subset with its full font.
    - Add the font size budget and the name-record check to CI.
    - Add the Licences screen, the `OFL.txt` files and the `NOTICE` file.

## Questions and decisions

| # | Question | Recommendation | Human decision (2026-12-05) |
|---|---|---|---|
| Q1 | Signage font: Timmana or Tenali Ramakrishna? The human decision keeps both open. The spike says to choose after an eye check. | Choose by eye on the test sheet. If there is no clear preference, choose Tenali Ramakrishna. Its file is smaller (153.4 KB against 171.0 KB). | **Timmana.** Tenali Ramakrishna is not used. |
| Q2 | Does a native speaker or a Telugu designer confirm that the real-world fonts look like real posters, signs, newspapers and handwriting? Spike 0002 asks for this. | Yes, after merge. Make a bead for the native speaker. It does not block this ADR, because the human already did the eye check. | Agreed. A bead for the native speaker follows the merge. |
| Q3 | Where does the app store a real-world font file? The spike says "add them to the content pack" and "cache on first use". | Use one shared Cache Storage cache for fonts, named `ot-pack-fonts` and keyed by the SHA-256 of the file. Two packs that use the same font then share one copy. The pack install checks the hash before `cache.put`. Pack clean-up deletes a font only when no `ready` or `staging` pack lists it. Install, recover and clean-up run under the `packs` Web Lock ([ADR-0002](0002-offline-storage-and-sync.md), "Content packs"). | Agreed. |
| Q4 | Font size budget. The spike gives sizes but no budget. | Set the budgets after bead OtherTongue-uei.12 measures the real variable subset. Use the measured size plus 10 % for the primary font. Use 180 KB for each real-world font. Fail the build if a subset is larger. | Agreed. |
| Q5 | Fallback stack. The spike stack has Windows fonts (Nirmala UI, Gautami), but no Apple Telugu font. | Keep the spike stack. Before you add Apple font names, test them on an iPhone and a Mac. The fallback shows only if the self-hosted font fails to load. | Agreed. |
| Q6 | English UI text font. The spike does not say which font shows English text. The subset keeps Basic Latin, so Noto Sans Telugu can show it. | Use the system UI font stack for English text. Use Noto Sans Telugu only on `lang="te"` text. This adds no font bytes for English. | Agreed. |
| Q7 | Did the human's conjunct check of the real-world fonts include the Chathura conjunct rows, or only its look? | If the check covered only its look, check the Chathura conjunct rows on the test sheet before this ADR is accepted. | **Yes.** The check included the Chathura conjunct rows. Chathura looks good. |

## Revisit when

- A shaping error appears in Noto Sans Telugu on a target browser.
- A lesson needs a real-world style that the five fonts do not cover.
- The app adds a long-reading mode (consider Noto Serif Telugu).
- Another language joins (each language module chooses its own fonts).
- The primary font subset exceeds the size budget in Q4.

## Links

- [Spike 0002: Telugu fonts](../spikes/0002-fonts.md) and its test sheet `spikes/fonts/test-sheet.html`
- Bead OtherTongue-iq3.8 (spike 0002)
- Project memory `fonts-decided-human-2026-12-05-primary-noto` (human font decision)
- [Keyboard spec](../specs/keyboard.md) section 8.3
- [ADR-0002: Offline storage, content packs and event sync](0002-offline-storage-and-sync.md)
- [SIL Open Font Licence 1.1](https://openfontlicense.org/)
