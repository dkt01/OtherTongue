# The drawings and the colors of the 8 decorated festivals: 3 options

- **Bead:** OtherTongue-cdta.34 (F6 of [the festival spec](../../docs/specs/festivals.md), section 15).
- **Date:** 2026-12-27.
- **Status:** Options for the human. Nothing is selected. The `accessibility` agent reviewed commit `2820e542` and asked for changes ([Accessibility notes](#accessibility-notes)). The designer made the changes ([After the review](#after-the-review)). The agent did not review the commit that has them.
- **Draft. Not native-verified.** Each drawing, each color, each festival name and each sentence of a notice in these files is a proposal. A reader confirms each drawing before it ships (the spec, section 5).
- **Designer:** the `ux-designer` agent ran with the model fable, as the bead says.
- **Inputs:** the design standard ([Festivals](../../docs/design-standard/festivals.md), [Add a festival](../../docs/design-standard/add-a-festival.md), [Motifs](../../docs/design-standard/motifs.md), [the Telugu skin](../../docs/design-standard/skins/telugu.md#festival-skins)), the spec, [the plan](../../content/plans/2026-12-23-festivals.md) (sections 1, 2, 6 and 7), the mockups of bead OtherTongue-cdta.1 (option B, frames F1a to F3) and [the reference page of the standard](../standard/index.html).
- **Telugu text.** The festival names are the drafts of `content/te/lexemes/`. The word on the card is అమ్మ (amma, "mother"), which is `agent-checked`. No native speaker has verified a text of these files.
- **Generated markup.** A script makes the 3 HTML files. Nobody edits them by hand. The script is not committed: it is in the git-ignored scratch folder of the worktree of this bead.

## How to open

Open `option-a.html`, `option-b.html` and `option-c.html` in a browser. Each file is self-contained: inline CSS, inline SVG, one small inline script, no network.

- The 3 files have the same 8 sections in the same order, with the same ids: `#sankranti`, `#ugadi`, `#ramzan`, `#bathukamma`, `#dasara`, `#deepavali`, `#christmas`, `#new-year`. To compare one festival, open the same id in the 3 files.
- A section has the subject, the doubts, the 3 colors, and then 4 frames: phone light, phone dark, desktop light, desktop dark. A phone frame is 360 px wide. A desktop frame is 1120 px wide and scrolls sideways in a narrow window.
- A frame shows the top of the Learn page on a festival day: the badge of 17 px on the logo tile, the notice with the drawing of 4.5 rem, and the next-lesson card with the drawing of 9.5 rem behind its text.
- "The 3 drawings alone" then shows each drawing larger, also on the card color of Script.
- The "Show" boxes at the top hide a kind of frame.
- The last 3 sections are the same in each file: forced colors, large text, and notes for the build.
- The pages are static. A button and a link in a frame do nothing.

## What the standard answers

The standard answers these questions, so the 3 options do not differ in them.

| Question | Answer of the standard |
| --- | --- |
| The visual style | Flat fills, lines of 1.6 units with round ends, no gradient, no shadow, no texture ([Drawing rules](../../docs/design-standard/motifs.md#drawing-rules)) |
| The slots and their sizes | `f-motif-card` 9.5 rem, `f-motif-badge` 1.0625 rem, `f-motif-tile` 4.5 rem ([Festivals](../../docs/design-standard/festivals.md)) |
| The colors of a drawing | 3 decoration colors for each skin, `--f-color-1` to `--f-color-3`, each with a light and a dark value. The card drawing has one color: the color of the letter of the skin |
| Text on a drawing | Only on the card drawing (the declared case). No text is on a festival color |
| What a drawing can show | Things from the door, the street and the table. No deity, no place of worship, no ritual object. No text and no digit |
| Motion and sound | None. No flash, no sparks, no fireworks effect |
| Forced colors | Each festival drawing is hidden. The notice stays and has an edge |
| The notice, the last line, the culture note | Their structure, their place and their buttons |
| Sankranti and Deepavali | The standard already draws kites and lamps, with their colors |

The standard does not answer one question: **which thing each drawing shows, and how the drawing is composed.** That is the question of the 3 options.

## What is the same in the 3 options

1. The 8 festivals and their order (rows A1 to A8 of the plan).
2. The 3 colors of each festival. Thus the colors do not depend on the option that the human selects.
3. The slots, the sizes, the notice, the last line and each text of the frame but the last words of the sentence of the notice.
4. Each drawing is one SVG `<symbol>` with the id `<skin>-<slot>-<option>`, for example `ugadi-tile-a`.
5. No drawing shows a deity, a place of worship or a ritual object. No drawing has text, a digit or motion. No drawing has fireworks, also not for Deepavali and for New Year's Day.
6. **No option draws the stack of flowers of Bathukamma** (doubt 6.6 of the plan).
7. The behavior with forced colors: one rule hides each festival drawing.

## The 3 options

### Option A: One sign

**The idea:** one known thing of the festival, drawn alone, as the kites and the lamps of the standard are.

Strengths:

1. It reads fastest at a small size. A learner can name the thing in the notice in one look.
2. It uses the 2 skins of the standard with no change: Sankranti A and Deepavali A are the drawings of the standard. Thus the 8 skins look like one family.
3. It puts the least detail behind the text of the card.

Weaknesses:

1. One sign carries all the weight. If the sign is wrong for a region or a community, the whole skin is wrong. Sankranti A has this doubt (kites, doubt 6.1).
2. A sign alone can look like an emblem. Thus 2 badges do not show the sign of the tile: Dasara has a feather and Christmas has a gold star.
3. New Year's Day A (a calendar) looks like an icon of an interface.

**It suits** a human who wants the calmest decoration and the smallest change to the standard.

### Option B: At the door

**The idea:** a small scene at the front of a house or in the street: the door, the steps, the roofs.

Strengths:

1. It obeys "things from the door and the street" most directly. Each drawing shows a place where people live, not a symbol.
2. It shows a custom of the house that a learner can ask a family about: the muggu, the garland, the lamps on the steps, the star on its pole.
3. It gives Sankranti a sign that fits more regions than kites (the plan, part 6.1).

Weaknesses:

1. A scene has more parts. At 4.5 rem the parts are small: see Deepavali B and Christmas B at their real size.
2. A badge of 17 px cannot show a scene. Thus each badge shows one part, and the tile and the badge agree less.
3. The scene of Ramzan needs the new moon, and the moon has doubt 6.5. The 2 garlands (Ugadi B and Dasara B) look alike.

**It suits** a human who wants the decoration to show how a street looks on the day.

### Option C: On the table

**The idea:** food of the day, or a thing that people hold and give.

Strengths:

1. No drawing of this option has a sign of a faith: no moon and no star.
2. It links to the words of the culture note. A note names the dish, and the drawing shows it.
3. It gives Dasara the first decoration idea of the plan: jammi leaves, which people give to each other.

Weaknesses:

1. Food looks alike at a small size. 2 bowls (Ugadi C, and Ramzan A of the other option) and 2 cakes (Christmas C and New Year's Day C, 7 days apart) are hard to tell apart.
2. Some subjects are not specific to Telugu families: a cake, dates, sugarcane.
3. Some food is also a part of worship in some homes (ugadi pachadi). A reader must say if a drawing of it is right.

**It suits** a human who wants no symbol of a faith in a decoration, and who accepts drawings that are less specific.

## The choices

You select for each festival. You can mix the options. The id of a choice is `<skin>-<option>`.

| # | Festival | A: One sign | B: At the door | C: On the table | The designer recommends |
| --- | --- | --- | --- | --- | --- |
| 1 | Sankranti | `sankranti-a` Kites. **The drawings of the standard** | `sankranti-b` A muggu at the door | `sankranti-c` Sugarcane and new rice | **B** |
| 2 | Ugadi | `ugadi-a` A raw mango and neem flowers | `ugadi-b` A garland of mango leaves | `ugadi-c` A bowl of ugadi pachadi | **A** |
| 3 | Ramzan | `ramzan-a` A bowl of sheer khurma | `ramzan-b` The new moon over the roofs | `ramzan-c` Dates and a glass | **A** |
| 4 | Bathukamma | `bathukamma-a` Loose flowers of the season | `bathukamma-b` A sprig of tangedu | `bathukamma-c` A basket of flowers | **A** |
| 5 | Dasara | `dasara-a` A palapitta on a branch | `dasara-b` A marigold garland on the door | `dasara-c` Jammi leaves | **C** |
| 6 | Deepavali | `deepavali-a` Lamps. **The drawings of the standard** | `deepavali-b` Lamps at the door | `deepavali-c` A lamp and a plate of sweets | **A** |
| 7 | Christmas | `christmas-a` A paper star lamp | `christmas-b` The star at the house | `christmas-c` A cake | **A** |
| 8 | New Year's Day | `new-year-a` A new calendar | `new-year-b` Paper flags and balloons | `new-year-c` A cake on a stand | **C** |

**Where the 2 skins of the standard are:** `sankranti-a` and `deepavali-a` are exact copies of the drawings of the standard. `deepavali-b` and `deepavali-c` keep the lamp badge of the standard and have a new card drawing and a new tile drawing. The other 64 drawings are new work of this bead.

## Colors

Each festival has 3 colors. They are the same in the 3 options. The values of Sankranti and Deepavali are the values of the standard, with no change. The other 36 values are new in this bead.

| Skin | `--f-color-1` light / dark | `--f-color-2` light / dark | `--f-color-3` light / dark |
| --- | --- | --- | --- |
| `sankranti` (standard) | Turmeric yellow `#E9A100` / `#FFC233` | Leaf green `#2E7D32` / `#81C784` | Kumkum pink `#C2185B` / `#FF8FB6` |
| `ugadi` | Mango leaf green `#3F8F2F` / `#9BD17F` | Neem flower yellow `#E0A800` / `#FFD95A` | Jaggery brown `#8D5A2B` / `#D9A76A` |
| `ramzan` | Saffron gold `#D99A00` / `#FFCB52` | Teal `#0F7C7A` / `#6FD3CF` | Date brown `#8A4B2A` / `#E0A27E` |
| `bathukamma` | Tangedu yellow `#E0A800` / `#FFD24D` | Gunugu pink `#B83280` / `#F29BCB` | Leaf green `#3C8A3F` / `#8FD08F` |
| `dasara` | Marigold orange `#E07B00` / `#FFB74D` | Jammi green `#4F8A2B` / `#A8D67E` | Palapitta blue `#1976B8` / `#7CC4F5` |
| `deepavali` (standard) | Flame yellow `#E08A00` / `#FFC233` | Night blue `#4B3BAE` / `#B7ACFF` | Clay `#A5451F` / `#F0946C` |
| `christmas` | Paper red `#C62828` / `#FF8A80` | Light gold `#E0A100` / `#FFD54F` | Green `#2E7D32` / `#81C784` |
| `new-year` | Blue `#1565C0` / `#90CAF9` | Coral `#E8590C` / `#FFAB7A` | Gold `#D9A400` / `#FFD24D` |

1. No text is on a festival color. A festival color needs no contrast ratio ([Festivals](../../docs/design-standard/festivals.md)), because the notice carries the meaning in words.
2. The names of the colors are for people. The code has only the token names.
3. The colors of Ramzan have no green. A green with a moon is a pair of a flag.
4. The colors of Dasara fit the 3 options: the blue is for the bird of option A, and for the door and the band of options B and C.
5. The plan has no color idea for New Year's Day. Its colors are a choice of the designer.
6. In the light theme the card drawing is faint. That is the declared case of the standard: the drawing has the color of the letter of the skin, so the text of the card keeps its contrast. A drawing with much detail (some of option C) shows less of that detail there.

## Doubts

The plan records doubts of the linguist. Each section of an option file names the doubts of its choice. This list has each doubt one time.

| Doubt | Choices that have it | Choices that avoid it |
| --- | --- | --- |
| **6.1 of the plan.** Kites at Sankranti are strongest in Hyderabad and Telangana. The muggu fits more regions. Row B98-14 of batch 98 asks a reader, and has no answer yet | `sankranti-a` | `sankranti-b`, `sankranti-c` |
| Sugarcane is from the knowledge of the designer, not from the plan. It is also the known sign of Pongal | `sankranti-c` | `sankranti-a`, `sankranti-b` |
| **6.5 of the plan.** The crescent is also a symbol of the faith. Lamps for Ramzan are not a known Telugu custom. No option draws a lamp for Ramzan | `ramzan-b` (a thin moon with no star, low over houses) | `ramzan-a`, `ramzan-c` |
| The name and the spelling of the sweet dish of Ramzan are not verified. Dates belong to the month of fasting more than to the festival day | `ramzan-a` (the name), `ramzan-c` (dates) | |
| **6.6 of the plan.** The stack of flowers of Bathukamma can stand for the goddess, so it can be a ritual object | None. `bathukamma-c` is the nearest: a basket with loose flowers | `bathukamma-a`, `bathukamma-b` |
| Ugadi pachadi is first a part of the worship of the day in many homes (knowledge of the designer, not verified) | `ugadi-c` | `ugadi-a`, `ugadi-b` |
| A garland of mango leaves is on the door at many festivals, not only at Ugadi | `ugadi-b` | `ugadi-a` |
| The palapitta: a news report of 2026 says that animal and bird lovers were concerned that bird catchers could harm the birds in the season of the festival. It is also an animal, and the standard forbids an animal as a character for a language motif. The drawing has no face and no pose of a character | `dasara-a` | `dasara-b`, `dasara-c` |
| Jammi: a news report says that households with a jammi tree also worship the tree at Dasara. The drawing shows the leaves that people give, not the tree. The 2 reports do not agree on which leaf people call "gold" | `dasara-c` | `dasara-a`, `dasara-b` |
| The custom of the bird and the custom of the leaves are customs of Telangana (the plan, part 2.5). Dasara is in the list for the 2 states | `dasara-a`, `dasara-c` | `dasara-b` |
| The marigold is also the lesson-end drawing of the Telugu skin. Bathukamma ends near Dasara, and its drawings are flowers too | `dasara-b` | `dasara-a`, `dasara-c` |
| The Christmas star recalls the star of the Christmas story, so it has a religious meaning. A news report says that the stars are most common in the 2 Godavari districts | `christmas-a`, `christmas-b` | `christmas-c` |
| New Year's Day has no drawing idea in the plan and no answer of a reader. The cake and the street parties are in news reports. The calendar, the flags and the balloons are choices of the designer | `new-year-a`, `new-year-b`, `new-year-c` | |

Pairs that look alike. Do not select the 2 of a pair together before you see them side by side:

- `christmas-c` and `new-year-c`: 2 cakes, 7 days apart. Their badges have 2 outlines: a slice, and a cake on a stand.
- `ugadi-b` and `dasara-b`: 2 garlands on a door.
- `ugadi-c` and `ramzan-a`: 2 bowls. Their badges have 2 outlines: the badge of `ugadi-c` has a mango leaf behind a smaller bowl.
- `sankranti-c` and `dasara-c`: at 17 px each badge is a long shape with lobes (an ear of rice, and one part of a jammi leaf). The 2 differ in color and in the form of the lobes, and the 2 festivals are about 9 months apart.

## Recommendation

**Sankranti B, Ugadi A, Ramzan A, Bathukamma A, Dasara C, Deepavali A, Christmas A, New Year's Day C.**

| Festival | Choice | Why |
| --- | --- | --- |
| Sankranti | `sankranti-b`, a muggu | The plan says that the muggu fits more regions than kites (part 6.1). It is a thing of the door. If the reader of row B98-14 names kites, `sankranti-a` is ready and is in the standard |
| Ugadi | `ugadi-a`, a raw mango and neem flowers | It is specific to Ugadi. The garland of option B is on the door at many festivals. The bowl of option C can be a part of worship |
| Ramzan | `ramzan-a`, a bowl of sheer khurma | It has no moon, so it is clear of doubt 6.5. It is about the festival day. The dates of option C belong to the month of fasting |
| Bathukamma | `bathukamma-a`, loose flowers | It is the safe idea of the plan. It shows many flowers, which is what the festival is about. The basket of option C is nearer to the stack |
| Dasara | `dasara-c`, jammi leaves | It is a thing that people give by hand, and it does not look like a drawing of another festival. If a reader says that the leaf is a ritual object, `dasara-b` is the fallback |
| Deepavali | `deepavali-a`, lamps | The plan records no doubt. The drawings are in the standard and need no new work. They read best at 4.5 rem |
| Christmas | `christmas-a`, a paper star lamp | It is the idea of the plan, and it is the most specific to Telugu-speaking Christian families. If a reader says that the star is a religious symbol, `christmas-c` is the fallback |
| New Year's Day | `new-year-c`, a cake on a stand | It is the one subject of this day with a source. It does not look like an icon of the interface (option A) and it is less childish than balloons (option B). It needs `christmas-a` or `christmas-b` for Christmas, not the cake |

The mix has 5 choices of option A. The reason is the size of the slots: a tile of 4.5 rem and a badge of 17 px show one thing better than a scene. The 3 other choices come from doubts that the plan or a source names, not from a preference for an option.

Each recommendation is a proposal of an agent. The human selects, and then a reader confirms each selected drawing.

## How a reader sees a drawing

The spec left this open (section 3, rule 10). This bead decides it as a **proposal**, and the text of the proposal is now in that rule.

**What the tools can show today:**

| Tool | What it shows | A picture |
| --- | --- | --- |
| The review portal | Each text of a batch as text, with bold and italic only. A link becomes its text. Context only from `lexeme` and `example` records ([the portal spec](../../docs/specs/review-portal.md), sections 3 and 8) | No. The portal also has no festival skin (the spec, section 13, row S12, and a test of section 14) |
| The review email | A `.txt` file and a `.html` file with "no scripts and no images" ([review-email.md](../../docs/review-email.md)) | No. The human sends the email from the mail account of the human, and can attach a file |
| The `content-batch` skill | A fixed list of categories. Each value that the reader confirms is in the question cells | No category for a picture |

**The decision: a drawing sheet.**

1. A drawing sheet is 1 picture of 1 festival skin. It shows the 3 drawings in their slots, in the 2 themes, and each drawing alone at a larger size, with the 3 colors. A label beside each color gives the name of the color in words. The texts of the sheet are the English name of the festival, the sheet ID and the names of the colors.
2. The sheet has an ID: the skin, a hyphen and a number, for example `ugadi-1`. The picture shows the ID.
3. A person or an agent makes the picture with Playwright from the selected symbols and colors of these design files, at one commit. The picture is a PNG file with a device scale of 2 or more, so that a reader can enlarge it. The file is in the git-ignored folder `review-email-out/`. Nobody commits it, and nobody puts it on GitHub.
4. The human sends the picture with the batch: as an attachment of the review email, or in the message that has the link to the portal.
5. The questions about one sheet are a group of `confirm-list` rows with the choices `yes; no`. Each row names the festival and the sheet ID. It gives in words the subject of the drawings and the name of each of the 3 colors. The row map of the batch file records the sheet ID, the design file and the commit.
6. A changed drawing gets a new sheet (`ugadi-2`) and new rows in a new batch.
7. The words of a row do not replace the picture. A reader who cannot see the picture well enough to judge the drawings answers "Not sure", and the human asks another reader. No row asks for the reason.

**Why:**

1. A reader cannot confirm a drawing that the reader did not see. Words about a drawing are not the drawing.
2. It needs no change of a tool now. The portal, the email tools, the validator and the skill stay as they are.
3. The row still obeys the skill: the confirmed value is in the question cells in words, and the sheet ID ties the words to one picture at one commit. Thus the evidence does not rest on a picture that can change.
4. "Yes; no" rows about statements obey rule R8 of [the legal check](../../docs/legal/festival-sources-and-readers.md). A reason after a "no" is free text, so rule R7 of that file applies to it, as it does to each festival row.
5. A phone shows an attached picture well. It shows an attached HTML file badly (review-email.md).

**Other choices that the designer did not take:**

- **Words only, no picture.** No tool work. But the reader then confirms a description, and the spec says "as the batch row shows them".
- **A drawing on the card of the portal.** Best for the reader: the picture is beside the question. But it needs a change of the portal spec (the set JSON and the client show text only), of row S12, of a test of section 14 and of the budget of the review chunk. The designer proposes it for a later bead, when more than one reader reviews drawings.
- **A link to a public page with the drawings.** The portal shows a link as text, and a draft decoration would be public before a reader confirmed it.

**The skill does not change now.** The decision uses the categories that the skill has. Bead OtherTongue-cdta.39 (F11) writes the rows. If the human accepts the proposal, that bead can add one line about the sheet ID to the skill.

**Not in `content/`:** row F-41 of the plan says that this point is open. This bead did not change that file, because other sessions work in `content/`. The `linguist` updates the row with bead OtherTongue-cdta.39.

## Additions to the standard that the choice needs

This bead changes no file of the standard. After the human selects, a bead applies these changes as [Changing the standard](../../docs/design-standard/changing-the-standard.md) says:

1. [The Telugu skin](../../docs/design-standard/skins/telugu.md#festival-skins): the colors and the drawings of each selected skin, and the row "Festival skins drawn".
2. The same chapter, "Proposed list": its ideas for Ramzan ("a crescent and lamps") and for Bathukamma ("a stack of flowers") are the ideas that the plan doubts (6.5 and 6.6). The list also has no row for Dasara and for New Year's Day (the spec, section 13, row S14).
3. The reference page `design/standard/index.html`: the symbols and the colors of each selected skin.
4. The notice at large text ([open point 9](#open-points-for-the-human)).

## For the build and for the content

For bead OtherTongue-cdta.36 (F8):

1. Each drawing is one `<symbol>` in the `<defs>` at the top of an option file, with a comment that names its festival. The view boxes are `0 0 120 120` (card), `-10 -10 20 20` (badge) and `0 0 72 72` (tile).
2. A symbol uses only the classes `f1`, `f2`, `f3` (fills), `l1`, `l2`, `l3` (lines of 1.6 units) and `glow` (the 2 skins of the standard only). It has no inline style, no color value, no id inside it, no text and no digit. A card symbol has no class: the slot sets its `fill` and `stroke`.
3. The badge takes its outline from the slot: 1.5 units in `--s-color-bg`, round joins.
4. The 3 symbols of one choice are 1.3 KiB or less with gzip (the largest is `dasara-c`). The proposal of the spec is 4 KiB for one skin (section 10). `dasara-c` is 30 kB before gzip, because each small leaf repeats its transform. The build can put the leaves of one twig in one group.
5. The `skin` values are `sankranti`, `ugadi`, `ramzan`, `bathukamma`, `dasara`, `deepavali`, `christmas` and `new-year`. Each obeys the pattern of the spec.
6. Copy a symbol with no change of a path. A change of a drawing or of a color after a reader confirmed it adds a `reopened` item (the spec, section 3, rule 9).

For beads OtherTongue-cdta.33 (F5) and OtherTongue-cdta.39 (F11):

1. Each frame has a draft of the sentence of the notice for its choice. The last words of the sentence name the drawing, so `notice_en` depends on the choice. The content bead writes the real sentence.
2. The frame of Ramzan has "Festival about now" and "about now", because its date is `expected`.
3. Row B98-14 (Sankranti) has no answer yet. Rows F-12 (the stack) and F-41 (New Year's Day) of the plan are not in a batch yet. The drawing sheets come after the selection of the human.

## Open points for the human

1. **Select one choice for each of the 8 festivals** ([the table](#the-choices)). The answer can be a list of 8 ids.
2. **Sankranti:** select now, or wait for the answer to row B98-14. A reader confirms the selected drawing in each case.
3. **Ramzan B** has the moon of doubt 6.5. The designer does not recommend it. Say if it stays as a candidate for a reader.
4. **Dasara:** the bird (a report of concern about bird catchers), the leaves (the tree is also worshipped), or the garland (it looks like other drawings).
5. **Christmas:** the star has a religious meaning. The cake has none, and is less specific.
6. **New Year's Day:** no reader gave an idea. Each of its 3 drawings rests on news reports or on a choice of the designer.
7. **The 36 new color values.** Accept them, or name a festival that needs other colors.
8. **The drawing sheet** ([How a reader sees a drawing](#how-a-reader-sees-a-drawing)): accept the proposal of rule 10, or select another choice.
9. **The notice at large text.** At 360 px and at 320 px with 200% text, the name of the festival crosses the drawing of the notice. The section "Large text" of each option file shows this at 360 px. The cause is the layout of the notice on the reference page of the standard: the drawing keeps a column of 4.5 rem, and the column of the name is then narrower than one word. The spec says that a drawing covers no text at 200% text and at a width of 320 px (section 11, rule 8). It is the same for each festival and each option, so it does not change the selection. The proposal has 3 parts:
   - **The layout.** When the notice is too narrow for the name beside the drawing, the drawing takes the first row alone, at the right, and the kicker and the name start below it.
   - **A long name.** The heading of the notice can break inside a long word of the English name: `overflow-wrap: anywhere` on the heading, or a soft hyphen (U+00AD) in `name_en`. The standard permits this for Latin text in a title ([Type](../../docs/design-standard/type.md#rules), rule 4). The layout alone is not sufficient: at 320 px with 200% text, "Bathukamma" is 287 px wide in a box of 256 px. The `accessibility` agent measured this, and the designer measured the same values. With `overflow-wrap: anywhere` the name stays in the box. The Telugu name is script text, so it never breaks inside a word ([the wrap rule](../../docs/design-standard/type.md#the-wrap-rule)).
   - **The test.** The bead that builds the notice tests the 8 names at 320 px and at 360 px with 200% text: no name crosses the drawing, no name is cut, and the notice does not scroll sideways.

   No frame of this bead draws the proposal, and no frame is 320 px wide with 200% text: the standard has no layout for that size yet ([Layout](../../docs/design-standard/layout-navigation.md#small-windows-and-large-text)). The bead that builds the notice applies the proposal, or a bead for the standard decides another layout.
10. **Which bead puts the selected skins into the standard** (the section above): bead OtherTongue-cdta.38 (F10), or a new bead.

## Accessibility notes

These are the notes of the `accessibility` agent about commit `2820e542`. They describe the files of that commit, not the files of the commit after it ([After the review](#after-the-review)).

Reviewer: the `accessibility` agent, commit `2820e542`. Method: Chromium renders of the 3 files, and Node calculations (WCAG contrast ratios, Machado color vision matrices). Verdict: CHANGES REQUESTED (0 blockers, 2 majors). No color choice and no subject blocks a user, because each drawing is a decoration and words carry the meaning. 3 badges need a new drawing, and the proposal of open point 9 needs one more rule.

Results: card-drawing text contrast Learn 4.53:1 light, 5.50:1 dark; Script 4.73:1 light, 7.08:1 dark (pass). Card drawing against card 1.09:1 to 1.37:1 (faint as intended). No text uses festival colors; light-theme yellows 2.0:1 to 2.5:1; dark theme each color 6.6:1 or more on the card. Forced colors (emulated): drawings hidden, notice keeps edge, text, buttons. From code: each drawing has aria-hidden; notice has a name and lang="te" / "te-Latn". 200% text at 320 and 360 px: the festival name crosses the drawing for each festival. axe-core: only results of the mockup page itself (repeated frames).

Color vision (no meaning depends on color, so no finding): hard pairs in one drawing (CIE76): ugadi mango green and jaggery brown (deuteranopia 7 light, 8 dark; protanopia 11 dark); christmas red and green (deuteranopia 16/6; protanopia 19); sankranti standard leaf green and pink (deuteranopia 15, achromatopsia 4); dasara marigold and jammi green (protanopia 10/19); new-year coral and gold (deuteranopia 13 light). For achromatopsia many pairs have almost the same lightness; shapes stay readable. The reader who confirms a color must get its name in words.

Findings: [MAJOR] badges dasara-c, sankranti-c, sankranti-b not one shape. [MAJOR] open point 9 proposal not sufficient at 320 px/200%. [MINOR] drawing sheet rows let a low-vision reader answer "yes" from words alone. [MINOR] same badge outline christmas-c/new-year-c; ramzan-a/ugadi-c bowls. [NIT] with forced colors the notice sentence still says "That is why the app has kites today"; no design fix needed, content can prefer a sentence true with no picture.

Seen, not part of this choice: at 320 px/200% the "Romanization" helper switch is 308 px in a 286 px column in these frames; the bead that builds the switches needs to test this.

Preference per festival (accessibility only, ease of seeing at 17 px and 4.5 rem): Sankranti A,B,C (A large shapes, solid badge). Ugadi A,B,C. Ramzan B,A,C (B most distinct badge but has doubt 6.5). Bathukamma C,B,A (C nearest to doubt 6.6). Dasara A,B,C. Deepavali A,C,B. Christmas A,B,C. New Year's Day B,C,A.

Not tested: screen readers, a real Windows contrast theme, real phone, Firefox, Safari, the app itself.

### After the review

The designer made the changes below after the review, on 2026-12-27. **The `accessibility` agent did not review the commit that has them.** Thus the preference list above is about the badges of commit `2820e542`.

| Finding | What changed |
| --- | --- |
| MAJOR: the badges of `dasara-c`, `sankranti-c` and `sankranti-b` are not one shape | Each of the 3 badges is now one path with one outline and one color. `sankranti-b`: the 4 long petals of the muggu as one shape (before: 4 petals and a dot). `sankranti-c`: an ear of rice as one shape (before: a stem and 5 grains). `dasara-c`: one part of a jammi leaf as one shape (before: a rib and 7 small leaves) |
| MAJOR: the proposal of open point 9 is not sufficient at 320 px with 200% text | [Open point 9](#open-points-for-the-human) now names 320 px and has 3 parts: the layout, a break inside a long English name, and a test of the 8 names at 320 px with 200% text. The section "Large text" of each option file says the same |
| MINOR: a reader with low vision can answer "yes" from the words of a row | Rule 10 of section 3 of the spec, and [How a reader sees a drawing](#how-a-reader-sees-a-drawing): each row gives the subject and the names of the colors in words, and the sheet labels each color with its name. A reader who cannot see the picture well answers "Not sure", and the human asks another reader. The picture has a device scale of 2 or more |
| MINOR: `christmas-c` and `new-year-c` have the same badge outline | The badge of `new-year-c` is now a cake on a stand, as its tile drawing is. `christmas-c` keeps the slice |
| MINOR: `ramzan-a` and `ugadi-c` have bowls of one shape | The badge of `ugadi-c` now has a smaller bowl with a mango leaf behind it. `ramzan-a` did not change |
| The leaf of the `bathukamma-b` badge is a speck at 17 px | The leaf is gone. A leaf in a second color cannot join the flower, because each part of a badge gets the outline in the page color. The badge is now the badge of `bathukamma-a` |
| The details of the `new-year-a` badge are not there at 17 px | The badge is now a page with a band at its top. The small square is gone, and the band is higher |
| NIT: the sentence of the notice names a drawing that is hidden with forced colors | No change in this bead. The content bead (OtherTongue-cdta.33) writes the real sentence and can prefer a sentence that is true with no picture |

Not changed:

1. The drawings that are exact copies of the standard: the 3 drawings of `sankranti-a` and of `deepavali-a`, and the lamp badge of `deepavali-b` and `deepavali-c`.
2. Each card drawing, each tile drawing, each color and each other badge.
3. The helper switch "Romanization" at 320 px with 200% text. It is not a part of this choice. The bead that builds the switches tests it.

New, from the designer: at 17 px the badges of `sankranti-c` and `dasara-c` are now both a long shape with lobes. The list of pairs in [Doubts](#doubts) has this point.

## Sources

- The plan: [content/plans/2026-12-23-festivals.md](../../content/plans/2026-12-23-festivals.md), sections 1, 2, 6 and 7. It is the source of each subject that this README does not mark in another way.
- The design standard and the reference page, for the kites and the lamps.
- Web pages, read on 2026-12-27. The designer used them for facts about customs only. No drawing copies a picture of a source.
  - Dasara, the jammi leaves and the palapitta: Deccan Chronicle, "Dasara Celebrated With Tradition", 21 October 2026, <https://www.deccanchronicle.com/southern-states/telangana/dasara-celebrated-with-tradition-1997688>.
  - Dasara, the jammi tree: Deccan Chronicle, "Jammi That Gave Refuge to Pandavas Weapons Hogs Limelight on Dasara", <https://deccanchronicle.com/southern-states/telangana/jammi-that-gave-refuge-to-pandavas-weapons-hogs-limelight-on-dasara-1829706>. Telangana Today, "Telangana: Over 1 lakh Jammi saplings to be planted ahead of Dasara", <https://telanganatoday.com/telangana-over-1-lakh-jammi-saplings-to-be-planted-ahead-of-dasara>.
  - Christmas, the paper stars: Lokmat Times, "Christmas stars shine bright in Andhra's Godavari", <https://www.lokmattimes.com/national/christmas-stars-shine-bright-in-andhras-godavari>. The Hans India, "Churches glow with colourful lights", <https://www.thehansindia.com/news/cities/vijayawada/churches-glow-with-colourful-lights-1155591>.
  - New Year's Day in the 2 states: The News Minute, "Telangana, Andhra celebrate New Year with pomp", <https://www.thenewsminute.com/article/telangana-andhra-celebrate-new-year-pomp-18631>. Deccan Chronicle, "AP rings in 2026 with prayer, parties and peace", <https://www.deccanchronicle.com/southern-states/andhra-pradesh/ap-rings-in-2026-with-prayer-parties-and-peace-1927767>. The News Minute, on the people at temples on the day, <https://www.thenewsminute.com/amp/story/andhra-pradesh/temples-andhra-and-telangana-see-new-year-rush-people-turn-numbers-74021>.
- No source: sugarcane for Sankranti, gunugu for Bathukamma, a new wall calendar in January, round sweets for Deepavali, dates for the festival day of Ramzan. They are from the knowledge of the designer, and each section says so.
- A news report is not a native speaker. It does not verify a drawing.

## Checks

The designer ran these checks on the 3 files with Playwright (Chromium), on 2026-12-27:

| Check | Result |
| --- | --- |
| Each file has 24 festival symbols, and each `<use>` finds its symbol | Pass |
| No festival symbol has text, a digit, an image, a gradient, a filter, motion, an inline style or a color value | Pass |
| No external asset | Pass |
| No error in the console, in the light and the dark scheme, at 360 px and at 1400 px | Pass |
| The page does not scroll sideways at 360 px. A wide frame scrolls in its own box | Pass |
| With forced colors on in the browser, 0 festival drawings are in view | Pass |
| Each link and each button of a frame at 100% text is 44 by 44 px or more | Pass |
| A look at each festival of each option: the 4 frames, the 3 drawings alone, and each badge at 4 times its size | Done by the designer. Not a check by a person |

After the review, the designer ran each check of the table but the last one again on the changed files. The designer also did these 2 checks:

| Check | Result |
| --- | --- |
| A look at each of the 24 badges at 17 px on the logo tile, in the 2 themes, with the pixels enlarged | Done by the designer. Not a check by a person |
| The width of each of the 8 English names at 320 px with 200% text, in the layout of open point 9 | "Bathukamma" is 287 px wide in a box of 256 px. With `overflow-wrap: anywhere` it stays in the box. The 7 other names stay in the box |

Not checked: a screen reader, Firefox and Safari, a real contrast theme of Windows, and each point that needs the real app. The `accessibility` agent reviewed commit `2820e542` ([Accessibility notes](#accessibility-notes)). It did not review the changes after that commit.
