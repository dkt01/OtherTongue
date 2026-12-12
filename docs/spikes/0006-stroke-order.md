# Spike 0006: Telugu stroke-order source, format and size

- **Bead:** OtherTongue-hqh.1.3 (epic OtherTongue-hqh.1)
- **Status:** Done. The legal-privacy review is in section 10. The human decides the source in bead OtherTongue-hqh.1.4.
- **Date:** 2026-12-11
- **Prototype:** [spikes/stroke-order/](../../spikes/stroke-order/) (throwaway). How to run it: section 9.
- **Feeds:** OtherTongue-hqh.1.4 (source decision), OtherTongue-hqh.1.5 (ADR), OtherTongue-hqh.1.9 (player design), OtherTongue-hqh.1.14 (first records).

This report is not legal advice. The stroke orders in the prototype are an agent draft. No native speaker has checked them. They are not content.

## 1. Summary

1. **No research dataset can be our source without a written licence from the rights holder.** No Telugu stroke dataset has an open licence. The LipiTk dataset from HP Labs India is for research only. Its terms forbid any commercial purpose and any reproduction in any format (section 2.2). Our packs are CC BY-SA 4.0, which allows commercial use (ADR-0007, "Effect on forks"). ADR-0007 section 4, item 7 already forbids imports under "research only" terms.
2. **May order from LipiTk ship? No.** The human's answer C on bead hqh.1.4 was: use the dataset only to work out the order, if order alone may ship. Order from LipiTk may not ship under CC BY-SA 4.0 without written permission from HP Inc. or Hewlett Packard Enterprise (sections 2.3 and 2.4). Section 10 has the legal-privacy note.
3. **Recommended source and method:** draw in-house. An agent drafts the order from cited primers with a lawful copy (order as a fact, no copied images). Bead OtherTongue-hqh.1.14 chooses the primers. An agent's memory is not a source. An agent or a person draws new centerline paths over the Noto guide with [draw.html](../../spikes/stroke-order/draw.html). The native speaker corrects the order on a static numbered sheet. The native speaker's order is final.
4. **Format:** one SVG path string for each stroke, in drawing order, in font units of the pinned Noto Sans Telugu file (1000 units per em, y down from the baseline), whole numbers, relative commands. A record is about 550 bytes for each letter.
5. **Size:** the first set (6 letters) is about 3.2 KiB; all 49 vowels and consonants are about 27 KiB; precomposed guninthalu (525 syllables) add about 400 KiB. All of this is about 21 % of the 2 MiB pack file limit.
6. **Guninthalu do not compose.** In Noto Sans Telugu, 323 of 525 consonant plus vowel-sign syllables are one precomposed glyph (section 6).
7. **Playback:** stroke-dashoffset with the Web Animations API, no library. 60 fps at 1x, 4x and 6x CPU slowdown on a 360 x 800 phone profile; 44 to 50 fps at 20x, in different runs (section 7). A real phone is not tested.
8. **Font drift:** a change of the font file or of the font weight moves the glyph. A check of the advance and the ink box finds it (section 8).
9. **Drawing time:** about 10 minutes for 3 letters by the agent, plus two correction passes. The time for a person is a guess (3 to 5 minutes for each letter).

## 2. Source of the stroke data

### 2.1 Search result (item 1)

Searched on 2026-12-11. The consult of 2026-12-11 (epic notes) found the first three rows. This search confirms them and adds three rows.

| Source | Content | Licence | Usable? |
|---|---|---|---|
| HP Labs India isolated handwritten Telugu characters (`hpl-telugu-iso-char`, online data, LipiTk, hosted by MILE Lab, IISc) | Pen traces (UNIPEN): about 270 samples of each of 166 classes | Research only, no redistribution, no commercial use (section 2.2) | No |
| IIIT and IEEE DataPort Telugu handwriting sets | Scanned images, not pen traces | Varies | No (no stroke order) |
| Fonts (Noto Sans Telugu and others) | Outlines, not strokes | OFL 1.1 | Guide only (section 3) |
| GitHub `krishr2d2/Telugu_Vowels_stroke_data` (new) | MATLAB pen traces for vowels, 525 training strokes | No licence file, so all rights reserved | No |
| Wikimedia Commons Stroke Order Project (new) | Stroke animations | CC licences | No Telugu files. The project covers CJK scripts. |
| *Basic Telugu*, Michigan State University Libraries, 2026 (new) | Open textbook. Writing activities list letters, but show no stroke order. | CC BY-NC 4.0 | No (NC, and no stroke data) |

We found no other Telugu online handwriting dataset with public terms.

### 2.2 LipiTk licence, quoted

Source: [lipitk.sourceforge.net/datasetlicense.htm](https://lipitk.sourceforge.net/datasetlicense.htm), read 2026-12-11. The page says "Last updated: 06/21/13". The Telugu page says: "The data is available only for research use." and "Downloading the dataset implies that you have understood and accepted the terms of the license agreement." Full licence text, word for word:

> **HP Labs India Indic Handwriting Datasets: License to Use**
>
> This dataset is the property of Hewlett-Packard Labs and is protected by applicable copyright laws.
>
> The dataset is distributed to Authorised Users under the following conditions:
>
> 1. The dataset can only be used for research purpose. It can not be used for any commercial purposes whatsoever.
> 2. The Authorized User shall not publish, retransmit, redistribute, sell, commercially exploit or otherwise reproduce any or all of the dataset in any format to anyone.
> 3. All usage of the dataset should be appropriately acknowledged. In publications, the dataset should be referred to by the given name.
> 4. In reporting the recognition result on this dataset, the manner in which the dataset is used by Authorised User should be specified such that sets used for learning are identified as used for such learning purpose and sets used for evaluation are separately idenitifed as used for such evaluation purpose.
> 5. HP may terminate Authorised User's license upon notice of failure to comply with any of these terms. Immediately upon termination, Authorised User shall destroy all copies of the dataset and use best endeavours to retrieve and destroy any copies of dataset wrongfully distributed by Authorised User.
> 6. Although reasonable efforts have gone into ensuring accuracy of the data and its annotation, HP Labs India makes no warranties or representations express or implied as to the accuracy or completeness of the dataset including warranty of non-infringement and implied warranties of merchantability and fitness for a particular purpose. Further, HP Labs India assumes no liability, obligation or responsibility for any errors or omissions in the dataset provided.
> 7. In no event will HP Labs India be liable for any direct, indirect, incidental, consequential, special and/or accidental damage of any sort whether arising in tort, contract or otherwise, caused by the use of this dataset even if HP has been informed of the possibility of such damages.

The page shows the conditions as a numbered list. The spelling is as on the page. The apostrophe in condition 5 is normalized.

### 2.3 May order alone ship? (pm notes (a))

**No**, not without written permission from the rights holder. Reasons (agent analysis; section 10 has the legal-privacy note):

1. **The licence is a contract.** The download page says that a download accepts the terms. The terms bind the person who downloads, whatever copyright says about facts.
2. **Our use is not research.** We would use the data to make product content. CC BY-SA 4.0 lets anyone use the content commercially (ADR-0007, "Effect on forks"). Condition 1 forbids "any commercial purposes whatsoever".
3. **Condition 2 can cover derived data.** A table of stroke orders, one for each letter, that comes from the traces can be a reproduction of part of the dataset "in any format".
4. **Project rule.** ADR-0007 section 4, item 7: "Do not import content under CC BY-NC, CC BY-ND, CC BY-NC-SA or any 'research only' terms."
5. **Copyright does not save it.** A stroke order is a fact or a method. Copyright does not protect facts or methods (section 10). A primer that states an order is a fact source. Its copy can have site terms, so read them (section 3). The dataset is different only because of its contract.

**No workaround.** Do not ask another person or project to download the data and give us the order. That is the same breach. A stroke order stated in a published paper is a fact source, like a primer, and we can cite it.

**Do not download the dataset.** The download itself accepts the terms. This spike did not download it. All numbers about it come from its public pages.

### 2.4 Permission from the rights holder (pm notes (b))

- The licence names Hewlett-Packard Labs as owner. The pages say "Copyright © 2002-2013 Hewlett-Packard Company". In the 2015 split, the research lab went to Hewlett Packard Enterprise (HPE), and HP Inc. got a licence to some of its IP (public reports, **unverified**). So the owner can be HP Inc. or HPE.
- MILE Lab at IISc Bangalore only hosts the files. The project list `liptk-dev AT lists.sourceforge.net` (no site update since 2013) cannot grant a licence either.
- The human sends the request to the legal or IP office of both companies. The request must:
  1. name the dataset by its given name, and ask the recipient to confirm that they own it and may grant a licence;
  2. say what we use: stroke order and stroke count for each letter, as a majority of writers; no traces, points or samples are published;
  3. ask for permission to publish the derived order under CC BY-SA 4.0, worldwide, perpetual and irrevocable, with commercial use by any person, forks included;
  4. give the credit text that we will use (condition 3).
- The answer must be in writing and signed by a person with authority. A reply on a mailing list is not enough. Nobody downloads the data before the licence arrives. Keep the letter outside git (it has names of HP staff). Record only its date in the source note.
- If a licence arrives: keep the downloaded data outside git, publish only counts and shares, and delete the traces after the canonical order is chosen. The traces with writer IDs are pseudonymous personal data. Licence condition 5 also requires their destruction on termination.
- We expect a slow answer or none. This is a guess.

### 2.5 Data quality, and how to choose one order (pm notes (c))

Facts from the dataset's structure file (`TeluguCharDatasetDirStructure.pdf`, 2009). This is a public description on the project site, not the dataset. The download terms apply to the dataset files.

- Writer IDs 0 to 146, not contiguous. HP removed 4 writers as "very noisy". Most writers wrote each class twice. Each class has 239 to 314 samples.
- Pen points are X, Y at 2500 points per inch. The time channel is 0 for all points for some writers, and set only at stroke ends for the others. So the stroke sequence is known only from the order in the file.
- The 166 classes are not the same as our letters. A mapping file exists. We did not read it.

Problems: the writers come from one collection and are not a sample of all schools. Pen lifts differ between writers (one letter can have 1 to 4 strokes). Loop direction differs. The talakattu is often written last (linguist consult), but not by all writers.

If permission arrives, choose the order as follows:

1. Use one sample for each writer (the first trial), so a writer counts once.
2. Make a signature for each sample: the stroke count, then for each stroke its start cell and end cell on a 3 x 3 grid of the letter's ink box.
3. The canonical order is the most common signature. Accept it only if it has 50 % or more of the writers and at least twice the count of the next signature. Otherwise mark the letter "contested" for the native speaker.
4. Record the share (for example "61 % of 138 writers") in the source note.
5. The native speaker's order is final in all cases.

### 2.6 Source record (ADR-0007 section 3)

Only if the rights holder grants permission. Field names follow ADR-0008 (`source_type`, `licence`).

| Field | Value |
|---|---|
| `source_type` | `dataset` |
| `title` | Isolated Handwritten Telugu Character Dataset (hpl-telugu-iso-char), online data, version 1.0, July 2009 (the given name on the dataset page) |
| `url` | https://lipitk.sourceforge.net/datasets/teluguchardata.htm |
| `accessed` | the date the data was read |
| `published` | 2009 |
| `author` | HP Labs India |
| `licence` | `all-rights-reserved` (ADR-0008 allows an SPDX ID, `public-domain` or `all-rights-reserved`) |
| `note` | Stroke order only, majority of N writers; used under written permission from the rights holder dated YYYY-MM-DD. No traces are copied. |

A primer used as an order reference gets a `book` source with title, publisher, year and page (`locator`), and no `url` for a book. It gets no image. Use only an official or lawful copy (ADR-0007 section 4, item 4). Do not trace, scan or redraw its numbered diagram or arrows. Each order needs a cited primer or the native speaker's check before it becomes content.

### 2.7 Other research datasets (pm notes (d))

Only the small GitHub vowel set in section 2.1. It has no licence, so we cannot use it. No newer Telugu online dataset was found (InkML, 2023 to 2026).

### 2.8 Dataset route compared with in-house drawing

| | Dataset route (answer C of hqh.1.4) | In-house drawing |
|---|---|---|
| Legal state | Blocked until the rights holder (HP Inc. or HPE) grants a written licence | Low risk (consult of 2026-12-11, section 10) |
| Paths | Still drawn in-house; traces are noisy and cannot ship | Drawn in-house |
| Order | Majority of about 140 writers | Agent draft from cited primers |
| Native speaker work | Same: the speaker checks every letter | Same |
| Lead time | Unknown (waits for the rights holder) | None |
| What it adds | A share number for each letter, which helps with contested letters | Nothing extra |

**Recommendation: in-house drawing (question 1, option 1).** The dataset adds only a share number, and the native speaker checks every letter anyway. The human can still ask for permission (section 2.4). That request does not need to block the work.

## 3. Authoring method (item 2)

**Tool:** [spikes/stroke-order/draw.html](../../spikes/stroke-order/draw.html). It is a local page with no library. It shows the letter in the pinned font, large and light grey, with a 50-unit grid. Inkscape can also do the work, but its document units and y axis do not match the font units, so each path needs a transform. The page avoids that step.

**Steps:**

1. Run `node spikes/stroke-order/serve.mjs` and open the printed address plus `draw.html`.
2. Type the letter and its item ID. Choose Load. The page measures the advance and the ink box from the font with a pixel scan. `check-font.py` (HarfBuzz) is the authority for these numbers. For the 4 letters tried (బ భ ఎ ల), both gave the same values.
3. Click points along the middle of the first stroke, in writing direction (about one point for each 50 units of curve).
4. Choose End stroke. Do the next strokes in order.
5. Copy the record. The page turns the points into smooth paths (Catmull-Rom curves, whole font units).

**Rule (legal-privacy, consult of 2026-12-11):** draw the centerline by hand. Use the glyph only as a picture behind the board. Do not make paths from the outline points of the font (skeleton or medial-axis tools). Such paths can be a derivative of the font. The prototype letters followed this rule: the agent placed the points by eye on a screenshot with the grid, then did one correction pass on a screenshot with thin lines. No stroke point comes from outline data. The drift check and the alignment check compute numbers from the glyph in memory (the advance, the ink box and distances), and store only those numbers. The source note of each record names the method and the tool, so the method can be audited.

**Where the order comes from:** for each letter, the drafting agent cites a primer with a lawful copy. Before an agent uses a primer, it reads the terms of the site that hosts the copy. It does not use a copy whose terms forbid commercial use or reuse. Example source: an official state textbook of the SCERT of Andhra Pradesh or Telangana, if it shows stroke order. Bead OtherTongue-hqh.1.14 chooses the primers and records them as `book` sources (section 2.6). An order with no cited source and no speaker check is not content. The orders in this prototype come from the agent's memory, so they are not content.

**Who draws:** an agent can draft. In the prototype, all stroke samples are inside the glyph. The median distance from the middle of the guide is 2 to 3 units, and the 90th percentile is 6.5 to 7.5 units (section 9). The first pass by eye was 10 to 20 units off in some curves. Two correction passes on zoomed screenshots with thin lines fixed this, so plan for them. The alignment check showed where to look; the agent moved the points by eye. The agent took about 10 minutes for 3 letters (not timed exactly). The time for a person with draw.html is a guess: 3 to 5 minutes for each letter (not measured). The native speaker does not draw. The speaker checks a static numbered sheet (bead OtherTongue-hqh.1.8). The linguist consult says that 15 to 20 letters fit in a 30-minute session.

## 4. Format (item 3)

One record for each akshara item (prototype: [strokes.json](../../spikes/stroke-order/strokes.json)):

```json
{
  "id": "te-akshara-ba",
  "script": "బ",
  "advance": 750,
  "ink": [36, -500, 715, 12],
  "strokes": ["M85-313c-1-11-11-46-8-66c3-20 ...", "M373-176c5 12 16 50 28 70 ..."]
}
```

1. **Coordinates:** font units of the pinned file (`units_per_em` 1000). Origin at the glyph origin on the baseline. x to the right. y down, so y is the negative of the font's y. The record does not depend on the ascender value.
2. **Tie to the font:** the set records the SHA-256 of the font file (`2a725e16…`, the subset in `apps/web/public/fonts/`) and of the source TTF (`e618af7b…`, ADR-0003 D7 and `scripts/fonts/noto-sans-telugu.source.json`). Each record holds the advance and the ink box for the drift check (section 8).
3. **Strokes:** one SVG path string for each stroke, in drawing order. The path direction is the pen direction.
4. **Precision:** whole font units. When one em (1000 units) is 320 px, one unit is 0.32 px. Relative commands are 30 % smaller than absolute ones, and a decimal place adds 47 % (section 5).
5. **Weight:** the guide must use weight 400. The font is variable (`wght` 400 to 700). At 700 the advance of బ grows from 750 to 812 units, so the strokes no longer fit (section 8).
6. **Not in the record:** video, GIF, timing and stroke width. The player sets these.

## 5. Size (item 4)

From `node spikes/stroke-order/size.mjs`. A record includes `id`, `script`, `advance`, `ink` and `strokes`.

| Letter | Strokes | Record bytes | Path bytes, relative, whole units | Absolute, whole units | Absolute, 1 decimal |
|---|---|---|---|---|---|
| బ | 2 | 518 | 426 | 607 | 891 |
| భ | 4 | 698 | 598 | 862 | 1262 |
| ఎ | 1 | 439 | 351 | 499 | 731 |

Mean 553 bytes for each letter. The 3 letters are 1659 bytes raw as one JSON array (the 3 records plus the brackets and commas) and 684 bytes with gzip. (బ and భ share a stroke, so gzip is better here than it will be for other letters.)

| Set | Raw | Gzip | Part of the 2 MiB pack file limit (ADR-0002 rule 16, Q5) |
|---|---|---|---|
| First set, 6 letters (ఎ ఏ బ భ ల ళ) | 3.2 KiB | 1.3 KiB | 0.16 % |
| Vowels and consonants, 14 + 35 = 49 | 26.5 KiB | 10.9 KiB | 1.3 % |
| Guninthalu, 35 x 15 = 525 precomposed, at 1.4 times a letter (a guess; at 3 times it is about 41 %) | 397 KiB | 164 KiB | 19 % |
| All of the above | 423 KiB | 175 KiB | 21 % |

Size is not a constraint. If guninthalu ever ship, put them in their own pack file.

## 6. Guninthalu (item 5)

The epic leaves guninthalu out of v1. This section says why they cost more than the letters.

Measured with [guninthalu.py](../../spikes/stroke-order/guninthalu.py) (HarfBuzz, pinned font). The 35 consonants are క to హ (U+0C15 to U+0C39) with ఱ, without the unused U+0C29 and U+0C34. The 14 vowels in section 5 are అ ఆ ఇ ఈ ఉ ఊ ఋ ౠ ఎ ఏ ఐ ఒ ఓ ఔ. The linguist confirms both lists in bead OtherTongue-hqh.1.14. The 15 signs are ా ి ీ ు ూ ృ ౄ ె ే ై ొ ో ౌ ం ః.

| Result of shaping | Syllables |
|---|---|
| One precomposed glyph | 323 (62 %) |
| The plain consonant glyph (same glyph ID as the bare consonant) plus a separate sign glyph | 202 (38 %) |
| A changed consonant glyph plus a sign glyph | 0 |

- ా ి ీ ె ే ై ొ ో ౌ: all 35 consonants give one precomposed glyph. The talakattu (the tick on top of క) drops or changes. For example, కి has a loop in place of the tick (ink top 773 against 725 for క), and కె has no tick (ink top 683).
- ు ూ: 31 consonants keep the plain glyph plus a sign. 4 consonants (for example ప) give one glyph with a different sign shape (పు is 998 units wide, against 711 for ప).
- ృ ౄ ం ః: plain consonant plus a sign for all 35.

So "consonant strokes + sign strokes" does not match the guide for 62 % of syllables. Options:

1. **Precompose:** draw each of the 525 syllables. About 397 KiB and 525 speaker checks (about 26 sessions of 30 minutes at 20 letters each, linguist estimate).
2. **Compose with exceptions:** strokes of the consonant without its talakattu (35 records), strokes of each sign (15 records), and an anchor for each pair. The anchors and the 4 special ు forms need special records. This is about 50 records plus a table of 525 anchors. The result can still differ from the guide shape, so the speaker must look at all 525.
3. **Sign on the carrier only (recommended if needed later):** animate only the sign, on the carrier క (ADR-0010 already teaches a sign on the carrier). That is 15 records, and the learner sees the change of the talakattu once.

## 7. Playback (item 6)

[index.html](../../spikes/stroke-order/index.html) plays the 3 letters. For each stroke it sets `stroke-dasharray` to the path length and animates `stroke-dashoffset` from the length to 0 with `element.animate()`. Opacity is 0 until the stroke starts, so the round line cap does not show a dot early. Pen speed is 1400 units each second at Normal, with 250 ms between strokes. The page also has Pause, Stop, Slow and Normal speed, and step-through with numbered start points. With reduced motion it shows the step-through view and never plays.

Measured with `node spikes/stroke-order/perf.mjs` (Playwright Chromium, headless, 360 x 800, device pixel ratio 2, all 3 letters at the same time, CPU slowdown with the Chrome DevTools protocol). Frame times come from `requestAnimationFrame`. Results vary a little between runs.

| CPU slowdown | Frames per second | 95th percentile frame | Frames over 34 ms |
|---|---|---|---|
| 1x | 60 | 16.8 ms | 0 |
| 4x | 60 | 16.7 ms | 0 |
| 6x | 60 | 16.8 ms | 0 |
| 20x | 44 to 50 (different runs) | 33.4 ms | 3 to 6 |

The 30 fps target holds with a wide margin on this setup. Limits: the CPU slowdown applies to the page's main thread. It does not slow raster, and a stroke-dashoffset animation repaints and rasters each frame. So this setup does not measure the raster cost of a low-end phone. Bead OtherTongue-hqh.1.11 (the player component) must measure one real low-end Android phone.

## 8. Font drift (item 7)

The strokes are in the font's units, so they fit only the glyph that they were drawn on. Measured effects:

| Change | Effect on బ |
|---|---|
| Weight 400 to 450 (same file) | Advance 750 to 759, ink box right edge 715 to 724 |
| Weight 400 to 700 | Advance 750 to 812, right edge 715 to 779 |
| New Noto release | Unknown. Any outline change can move the strokes off the guide. |

Rules for the ADR:

1. The player draws the guide as SVG `<text>` at `font-size` 1000 and position (0, 0) in the same SVG as the strokes. Then the font units and the SVG units are the same, with no CSS line-height in the way. The viewBox must cover the union of the advance and the ink box: the tick of భ goes to x = 794, past the advance of 750.
2. The guide sets `font-weight: 400` explicitly.
3. The app uses `font-display: swap`. The player must wait for `document.fonts.load()` before it shows strokes. A fallback font does not fit the strokes.

**Check:** [check-font.py](../../spikes/stroke-order/check-font.py) shapes each letter with HarfBuzz in the pinned font and compares the advance and the ink box with the record (tolerance 1 unit). It passes on the pinned file. It fails on instances at weight 450 and 700 (exit code 1). They are not in the repository. To make one, run this in the venv of `scripts/fonts/requirements.txt`: `python -c "from fontTools.ttLib import TTFont; from fontTools.varLib.instancer import instantiateVariableFont as inst; f = inst(TTFont('apps/web/public/fonts/noto-sans-telugu/NotoSansTelugu-wght-subset.2a725e16.woff2'), {'wght': 450}); f.flavor = None; f.save('w450.ttf')"`, then `python spikes/stroke-order/check-font.py w450.ttf`. The browser page does the same check with a canvas pixel scan (tolerance 1 unit), because `measureText()` bounding boxes in Chromium were 4 to 13 units off. A box check does not find a change inside the box. The validator bead can also store a hash of each glyph's outline data, and send any change to a person.

When the font changes: run the check. If a letter fails, redraw it or move it, and send it to the speaker again only if the order changed.

## 9. Prototype

Files in [spikes/stroke-order/](../../spikes/stroke-order/): `index.html` (player), `draw.html` (drawing tool), `path.js` (points to path), `measure.js` (advance, ink box, glyph mask), `make-strokes.mjs` (writes `strokes.json`), `strokes.json`, `size.mjs`, `perf.mjs`, `check-font.py`, `guninthalu.py`, `serve.mjs`.

Run from the repository root:

```sh
node spikes/stroke-order/serve.mjs        # prints http://127.0.0.1:<port>/spikes/stroke-order/
node spikes/stroke-order/perf.mjs         # frame rate, font check, screenshots
node spikes/stroke-order/size.mjs         # size numbers
python spikes/stroke-order/check-font.py  # needs the venv of scripts/fonts/requirements.txt
```

**Alignment, measured** (`perf.mjs`). The check takes a sample every 4 units along each stroke. It measures the distance to the glyph edge on both sides, and reports half the difference: the offset from the middle of the guide. It only measures; it never moves a point. Samples within 40 units of a stroke end are left out. Where one side runs 120 units or more, the sample is at a join or a crossing, where the band is not one stroke wide; it is counted, not measured. The guide band is about 85 units wide. Target for drawn records: 0 samples outside, and a 90th percentile of 10 units or less. The maximum values are at the edges of joins, where the band widens.

| Letter | Samples | At a join (not measured) | Outside the glyph | Median offset | 90th percentile | Maximum |
|---|---|---|---|---|---|---|
| బ | 471 | 21 | 0 | 3 | 6.5 | 35.5 |
| భ | 608 | 38 | 0 | 2 | 7.5 | 39 |
| ఎ | 427 | 15 | 0 | 3 | 7 | 24 |

"Correct alignment" has two parts. The frame is exact: the guide and the strokes use the same font units, and the measured advance and ink box match the font to 0 units (section 8). The drawing is close: the numbers above.

All strokes over the Noto guide (light and dark):

![Three letters with their strokes over the Noto Sans Telugu guide, light theme](../../spikes/stroke-order/screenshot-light.png)

![The same in the dark theme](../../spikes/stroke-order/screenshot-dark.png)

Step-through view (the reduced-motion view), stroke 2 of each letter, with numbered start points:

![Step-through view with numbered start points](../../spikes/stroke-order/screenshot-steps.png)

The orders shown are an agent draft: బ in 2 strokes (left part, then right part from the middle point), భ in 4 (బ's two parts, the tick on top, then the short stroke below), ఎ in 1 (start inside the crossing, round the loop, then the big curve). The native speaker must check them.

## 10. Legal-privacy review

The legal-privacy agent reviewed sections 1, 2, 3 and 12 on 2026-12-11. Its verdict was CHANGES REQUESTED (0 blockers, 1 major). The author fixed all findings in this version:

1. MAJOR: the report said HP Labs went to HP Inc. Public reports say the research lab went to Hewlett Packard Enterprise. Fixed: the owner is "HP Inc. or HPE (unverified)", and the request goes to both (section 2.4).
2. MINOR: summary item 1 said that no dataset can be our source, but item 2 allowed it with permission. Fixed: item 1 now says "without a written licence".
3. MINOR: section 2.3 did not say that a download by another person for us is the same breach, or that an order in a published paper is a fact source. Fixed.
4. MINOR: the request in section 2.4 was not complete. Fixed: section 2.4 has the full list.
5. MINOR: the report named no primer, and an agent's memory is not a source. Fixed: section 3 says where the order comes from; bead hqh.1.14 chooses the primers.
6. MINOR: option B of question 1 had no conditions. Fixed: no download before the licence, and a non-commercial licence is not enough (now option 2).
7. NIT: the page uses a numbered list. Fixed in section 2.2.
8. NIT: the dataset's given name and ID were not copied from the page. Fixed in sections 2.1 and 2.6.

In panel run 1 (PR #197), legal-privacy passed the report with 1 MINOR (read the terms of the site that hosts a primer) and 2 NITs (wording on outline data; writer data if a licence arrives). All 3 are fixed in sections 2.4 and 3.

The note of the agent, with small edits for length:

> This note is not legal advice. The reviewer is not a lawyer. Ask a lawyer before you rely on it for a release.
>
> **1. Licence quote.** The quote in section 2.2 is correct. I compared it word by word with the licence page on 2026-12-11, including "Authorised" and "Authorized" and the misspelling "idenitifed". The only difference is the apostrophe in condition 5.
>
> **2. May order derived from LipiTk ship under CC BY-SA 4.0? No.** It may not ship without a written licence from the rights holder.
> - **Contract, not copyright, is the barrier.** A stroke order is a fact or a method of writing. Copyright does not protect facts or methods (US 17 U.S.C. 102(b); India: the originality test in *Eastern Book Co v Modak*; EU and UK: idea and expression). But the download page makes the terms a contract ("browse-wrap"). Courts in the US and in India can enforce such terms when the notice is clear, and here the notice is clear. The contract binds the person who downloads.
> - **"Research purpose".** Making content for a product is not research. Condition 1 forbids "any commercial purposes whatsoever". CC BY-SA 4.0 lets every user use the content commercially. If we publish under it, we enable the commercial use that condition 1 forbids.
> - **Condition 2.** A table of majority orders is not a copy of the traces. But "otherwise reproduce any or all of the dataset in any format" is broad. HP can argue that it covers data derived from the dataset. The risk is real, but it is not certain.
> - **Forks.** A fork that takes our packs did not download the data and has no contract with HP. Facts carry no copyright, so the fork's risk is low. The risk is ours: breach of contract, termination under condition 5, a demand to remove the data, and a false statement under our own CONTRIBUTING clause ("its source allows this licence").
> - **Database rights.** The EU sui generis right (Directive 96/9/EC) and the UK right protect only makers in the EU or the UK (article 11). The maker here is HP Labs India, part of a US company. India has no sui generis database right. India protects a compilation only as an original literary work, and we do not copy its selection or arrangement. So database rights add little risk. The contract is the main barrier.
> - **ADR-0007 section 4 item 7** forbids imports under "research only" terms. Derived order is near the line. The purpose of the rule (no conflict with CC BY-SA 4.0 and commercial forks) applies fully. A written licence that allows CC BY-SA 4.0 would remove the conflict. Then no ADR change is necessary.
> - **No workaround.** Do not ask another person or project to download the data and give us the result. That is the same breach, and it can encourage a breach. A stroke order stated in a published paper is a fact source, like a primer, and you can cite it.
> - **The condition of answer C on bead hqh.1.4 is not met.** pm must ask the human again.
>
> **3. Permission route.** MILE Lab, IISc only hosts the files, and the list `liptk-dev` cannot grant a licence. The owner can be HP Inc. or HPE. Send the request to the legal or IP office of both companies, with the content in section 2.4. The answer must be written and signed by a person with authority. Nobody downloads the data before the licence arrives. Keep the letter outside git, because it contains the names of HP staff.
>
> **4. In-house method under OFL 1.1: low risk.** OFL 1.1 controls the Font Software and its modified versions. Centerlines placed by hand over a rendered glyph are a new drawing. They are not font software, and they contain no outline points. OFL says that documents made with the font are not under the OFL. In the US, the typeface design itself has no copyright (37 CFR 202.1(e)). In the UK and the EU, a typeface design can have protection, but a line through the middle of a letter, which every writer of the letter makes, copies only the letter shape. To read the advance and the ink box is normal use of the font: these are numbers, not a copy of the font. A hash of a glyph's outline data for a drift check is also not a copy. Conditions: commit only metrics and hashes, never extracted outline points or glyph SVGs. Keep the rule against skeleton or medial-axis tools. Screenshots of the font in the report are documents made with the font, so they are allowed.
>
> **5. Primers as fact sources and source records.** These are correct under ADR-0007. Section 4 item 6 lets us use a copyrighted textbook to check a fact, if we do not copy its words or images. A stroke order is a fact. Do not trace, scan or redraw the primer's numbered diagram or arrows. Use only official or lawful copies (item 4). The `book` record is correct: `url` empty, `author` the publisher, the page in `locator`. The `dataset` record follows ADR-0008 (`source_type`, `licence` `all-rights-reserved`, permission in `note`, no personal data). Use the exact given name and ID from the page (condition 3). The agent's own memory is not a source. Each order needs a cited primer or the native speaker's check before it becomes content.
>
> **6. Other points.** Privacy: the in-house method processes no personal data. The native speaker stays `ns-1` (ADR-0007 section 5). We did not download the dataset, which contains writer IDs, and this is correct. I recommend option 1 in question 1 (option A when the agent reviewed; the options were renumbered later). If the human chooses option 2, add the two conditions (no download before the licence; a non-commercial licence is not enough).
>
> Sources of the agent (read 2026-12-11): the two LipiTk pages above, [Hewlett Packard Labs (Wikipedia)](https://en.wikipedia.org/wiki/Hewlett_Packard_Labs), [IEEE Spectrum: Hewlett-Packard splits again, but what about the labs](https://spectrum.ieee.org/view-from-the-valley/at-work/innovation/hewlettpackard-splits-again-but-what-about-the-labs).

## 11. Not verified

- Stroke orders of the prototype letters: agent draft only.
- Frame rate on a real phone (section 7).
- Who owns the LipiTk data today, and whether its contact list works (section 2.4).
- The 166-class mapping of the LipiTk data (section 2.5).
- Drawing time for a person (section 3).
- A lawful primer that shows Telugu stroke order. None was confirmed in this spike. If none exists, the native speaker's check is the only source of the order, and it costs more speaker time.
- The 35 consonants and 14 vowels used for the counts (section 6). The linguist confirms them.
- The prototype plays 3 letters at once. Its live region names the letter, so it is not a model for the real player (one letter, "Stroke n of m" only).

## Sources

All read on 2026-12-11.

- [LipiTk dataset licence](https://lipitk.sourceforge.net/datasetlicense.htm)
- [LipiTk HP Labs India datasets](https://lipitk.sourceforge.net/hpl-datasets.htm)
- [LipiTk Telugu character dataset page](https://lipitk.sourceforge.net/datasets/teluguchardata.htm)
- [Telugu dataset structure (PDF)](https://lipitk.sourceforge.net/datasets/teluguchar/TeluguCharDatasetDirStructure.pdf)
- [GitHub krishr2d2/Telugu_Vowels_stroke_data](https://github.com/krishr2d2/Telugu_Vowels_stroke_data) (licence field read with the GitHub API: none)
- [IEEE DataPort Telugu handwritten character dataset](https://ieee-dataport.org/open-access/telugu-handwritten-character-dataset)
- [Commons Stroke Order Project](https://commons.wikimedia.org/wiki/Commons:Stroke_Order_Project)
- [Basic Telugu, MSU Libraries](https://openbooks.lib.msu.edu/basictelugu/) (licence statement on the book page)
- [IIT Madras online Telugu handwriting project](https://biotech.iitm.ac.in/faculty_website/CNS_LAB/OHwCR.html) (stroke tiers; no dataset)

## 12. Questions for the human (bead OtherTongue-hqh.1.4)

Human answers (2026-12-11): 1 option 1, 2 agree, 3 agree, 4 agree, 5 agree (bead OtherTongue-hqh.1.4 notes).

1. **Source.** Your answer C on bead hqh.1.4 (2026-12-11) was: use the LipiTk dataset only to work out the order, if order alone may ship. This spike finds that it may not ship without written permission from the rights holder. Choose one:
   - Option 1: drop the dataset. An agent drafts the order from cited primers. Where no primer shows the order, the native speaker's check is the source. The native speaker decides in all cases (recommended).
   - Option 2: option 1 as the plan, and also ask HP Inc. and HPE for a licence (section 2.4). Nobody downloads the data before a signed licence arrives. A licence that allows only non-commercial use is not enough. Use the data only if the licence arrives before the first records are drawn.
   - Option 3: keep answer C as written: use the LipiTk dataset only to work out the order, if order alone may ship. This spike finds that this condition is not met (section 2.3).
2. **Method.** Draw new centerline paths by hand, with the Noto glyph only as a visual guide. Do not make paths from the font outline. Record the method in the ADR (section 3). Agree?
3. **Who draws.** An agent drafts the paths with draw.html, and the native speaker corrects the order on a static numbered sheet. Agree?
4. **Licence.** CC BY-SA 4.0 for the stroke records, with a "stroke data" row in `content/NOTICE.md`. CC0 is the other choice, and it is a policy change (ADR-0007 section 1). Agree?
5. **Guninthalu later** (not an item of hqh.1.4). If they come later, use section 6, option 3 (sign on the carrier only). Agree, or leave open?
