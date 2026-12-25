# Spec: lessons, quizzes and the lesson engine

- **Status:** Complete (bead OtherTongue-6l7.48). Bead OtherTongue-6l7.157 wrote the section "Alpha mode". Claims about Telugu that are marked "proposal" are not verified.
- **Decision:** [ADR-0010](../adr/0010-lesson-and-quiz-format.md), and [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) for alpha mode. This spec gives the details. If this spec and an ADR disagree, the ADR wins.
- **Code:** schemas in `content/schema/v1/`, checks in `packages/content-tools/src/`, Telugu akshara rules in `packages/lang-te/src/akshara.ts`.

## 1. Records

Files: `content/<lang>/tracks/`, `units/`, `lessons/` and `notes/`, one record in each `<id>.json` file (ADR-0010 section 1). All records have `schema_version`, `type`, `id` and `language`. Their schemas are closed: an unknown field is an error.

An ID matches `^[a-z0-9-]{1,64}$` and starts with `<lang>-track-`, `<lang>-unit-`, `<lang>-lesson-` or `<lang>-note-`. A lexeme ID must not start with one of these. v1 has one track, `te-track-core`.

The record type `note` and the ADR-0008 field `note` are different things. The record type holds English teaching text that learners see. The field holds a comment for authors, and the pack does not ship it. A `note` record can have the field `note`.

| Record   | Field                                                   | Type                 | Required | Limit                            |
| -------- | ------------------------------------------------------- | -------------------- | -------- | -------------------------------- |
| `track`  | `title_en`                                              | string               | yes      | 1 to 80 characters               |
|          | `units`                                                 | unit IDs, in order   | yes      | 1 or more, each once             |
| `unit`   | `title_en`                                              | string               | yes      | 1 to 80 characters               |
|          | `lessons`                                               | lesson IDs, in order | yes      | 1 or more, each once             |
| `lesson` | `strand`                                                | `speech` or `script` | yes      |                                  |
|          | `title_en`                                              | string               | yes      | 1 to 80 characters               |
|          | `new_items`                                             | refs                 | yes      | each once; empty for a refresher |
|          | `steps`                                                 | steps, in order      | yes      | 1 or more                        |
| `note`   | `revision`                                              | integer              | yes      | 1 or more                        |
|          | `text_en`                                               | string               | yes      | 1 to 1000 characters             |
|          | `items`                                                 | refs, in order       | yes      | each once; can be empty          |
|          | `verification`                                          | object               | yes      | ADR-0008 section 10              |
|          | `tags`, `sources`, `questions`, `note`, `superseded_by` |                      | no       | as in an ADR-0008 example record |

A **ref** is the ID of a lexeme, a form or an example. `track`, `unit` and `lesson` records have no `revision`, no `verification` and no `draft` field.

## 2. Steps and quiz types

Every Telugu word in the examples below is only an ID.

| Step `kind` | Field          | Type                               | Required |
| ----------- | -------------- | ---------------------------------- | -------- |
| `present`   | `items`        | 1 to 5 refs, each once             | yes      |
|             | `say_aloud`    | boolean                            | yes      |
|             | `romanization` | `show` (default), `fade` or `hide` | no       |
|             | `fonts`        | font IDs (section 4), each once    | no       |
| `note`      | `note`         | note ID                            | yes      |
| `quiz`      | `quiz`         | one quiz object                    | yes      |

A **facet** is `script`, `audio`, `gloss` or `romanization`.

| Quiz `type`   | Fields (all required, except `accepts`)                             | `allowRomanized` (constant in code) |
| ------------- | ------------------------------------------------------------------- | ----------------------------------- |
| `recognition` | `target` ref, `prompt` facet, `answer` facet, `choices` 2 or 3 refs | `false`                             |
| `recall`      | `target` ref, `prompt` `gloss` or `audio`, `accepts` refs           | `true`                              |
| `listening`   | `target` ref, `answer` facet, `choices` 2 or 3 refs                 | `false`                             |
| `matching`    | `pairs` 2 to 5 refs, `left` facet, `right` facet                    | `false`                             |
| `tracing`     | `target` ref                                                        | `false`                             |
| `typing`      | `target` ref, `prompt` `audio` or `gloss`, `accepts` refs           | `false`                             |

`typing` comes from an amendment of ADR-0010 (section 5, rule 14; bead OtherTongue-6l7.213). The schema and the validator accept it (bead OtherTongue-6l7.226). The lesson engine and the player run it (bead OtherTongue-6l7.59). A typing step is practice: it has an outcome but makes no review record. It names no key list. The letter lock derives the locked keys (bead OtherTongue-6l7.212.2 adds the rules to this spec).

One full example for each step kind and quiz type:

```json
{
  "schema_version": 1,
  "type": "lesson",
  "id": "te-lesson-family-1",
  "language": "te",
  "strand": "speech",
  "title_en": "Mother and father",
  "new_items": ["te-amma", "te-nanna", "te-anna"],
  "steps": [
    {
      "kind": "present",
      "items": ["te-amma", "te-nanna", "te-anna"],
      "say_aloud": true,
      "romanization": "show",
      "fonts": ["suravaram"]
    },
    { "kind": "note", "note": "te-note-family-address" },
    {
      "kind": "quiz",
      "quiz": {
        "type": "recognition",
        "target": "te-amma",
        "prompt": "script",
        "answer": "gloss",
        "choices": ["te-nanna", "te-anna"]
      }
    },
    {
      "kind": "quiz",
      "quiz": { "type": "recall", "target": "te-nanna", "prompt": "gloss", "accepts": [] }
    },
    {
      "kind": "quiz",
      "quiz": {
        "type": "listening",
        "target": "te-anna",
        "answer": "gloss",
        "choices": ["te-amma", "te-nanna"]
      }
    },
    {
      "kind": "quiz",
      "quiz": {
        "type": "matching",
        "pairs": ["te-amma", "te-nanna"],
        "left": "audio",
        "right": "script"
      }
    }
  ]
}
```

A tracing step is in a script lesson, because its target is an akshara:

```json
{ "kind": "quiz", "quiz": { "type": "tracing", "target": "te-akshara-a" } }
```

A typing step is also in a script lesson. Here `te-amma` is met earlier in the script strand, so the prompt can be `gloss`. A decodable word that is not met needs the prompt `audio`:

```json
{
  "kind": "quiz",
  "quiz": { "type": "typing", "target": "te-amma", "prompt": "gloss", "accepts": [] }
}
```

The `matching` pairs of the example give the due-review warning of section 6, unless other steps of the track ask `te-amma` and `te-nanna` from `audio` to `script`.

## 3. Script items (`akshara` lexemes)

A script item is an ADR-0008 lexeme with `part_of_speech` `akshara` and the field `akshara_kind`. Only such a lexeme has `akshara_kind`.

### Kinds

| `akshara_kind` | `script` holds                                               | Quiz types                                | Clip text (`tts_text`) | Gloss wording     |
| -------------- | ------------------------------------------------------------ | ----------------------------------------- | ---------------------- | ----------------- |
| `vowel`        | one independent vowel                                        | recognition, listening, matching, tracing | `అ, W`                 | the letter a      |
| `consonant`    | one consonant                                                | recognition, listening, matching, tracing | `క, W`                 | the letter ka     |
| `syllable`     | one consonant and one vowel sign                             | recognition, listening, matching, tracing | `మా, W`                 | the syllable maa  |
| `vowel-sign`   | the sign on క                                                | recognition, listening, matching, tracing | `కా, W`                 | the vowel sign aa |
| `anusvara`     | అం                                                           | recognition, listening, matching          | `అం, W`                | the anusvara      |
| `visarga`      | అః                                                           | recognition                               | `అః`                   | the visarga       |
| `virama`       | క్                                                            | none                                      | `W`                    | the virama        |
| `doubled`      | a consonant, virama and the same consonant                   | none                                      | `అక్క, W`               | the doubled ka    |
| `conjunct`     | a consonant, virama and another consonant, or a longer stack | none                                      | `అస్త, W`               | the conjunct sta  |

The validator checks `script` against the kind. The gloss wording is the `gloss_en` convention; the validator does not check it. The Latin letters in the gloss wording are the casual romanization ([romanization.md](romanization.md) section 4) of the letter, the sign or the stack. For `doubled`, they are the casual form of the single consonant. Casual forms merge some sounds (for example ట and త), so a `present` step also shows the ISO 15919 form (ADR-0010 section 4, rule 11).

These rules are for v1, which has Telugu only. v1 has no script item for ఌ, ౡ or their signs ౢ and ౣ (curriculum A5). The validator reports such a `script` as a kind error. Other words can still hold these letters ([romanization.md](romanization.md) section 2.2), but such a word is not decodable.

A conjunct has no vowel sign. A syllable item and a vowel-sign item never have the same `script`. An akshara `script` has no U+200C and no U+200D. An akshara lexeme has no `forms`.

### Short and long vowels

No listening step, matching step with `audio`, or recognition step with `audio` holds two akshara that differ only in vowel length (bead OtherTongue-6l7.219). This applies to letters (అ and ఆ), signs and syllables (కి and కీ). A consonant has the short vowel a, so క and కా are such a pair. A device voice that says one akshara alone can make the two sound the same length (bead OtherTongue-6l7.199).

The rule covers each akshara of the step: the target, the choices and the pairs. The exception: both akshara have a clip in state `approved`. The validator checks this rule for akshara items only. It does not check words.

### Clip text frames

W is a `native-verified` word (ADR-0010 section 4). The frames above are proposals until the linguist confirms each one by native listening (bead OtherTongue-grp). Frame options for the linguist:

1. A comma between the unit and W (proposal): `అ, W`.
2. A full stop, for a longer pause: `అ. W`.
3. The unit twice: `అ, అ, W`.

The ADR-0008 rule "`tts_text` has the same letters as `script`" does not apply to a script item, because the clip says W too. In its place, this boundary rule applies to the text as written:

1. `tts_text` starts with the unit. For `doubled` and `conjunct`, it starts with అ and then the unit.
2. After that start, the text ends, or the next character is a space, a comma or a full stop. So `కా, W` is an error on the item క, and a word that only begins with the unit is an error too.
3. A `virama` item has no such rule.

A script item with no `tts_text` gives a warning. A `visarga` item is exempt, because its clip says only its `script`. ADR-0006 D5 step 4 and ADR-0009 also state the same-letters rule. Each has a pointer to this exception. The human confirmed it on 2026-12-09 (bead OtherTongue-641).

### ID and fold

A letter, syllable, doubled or conjunct ID is `<lang>-akshara-` and the folded ISO 15919 form of `script`. A vowel sign, the anusvara and the visarga use `<lang>-akshara-sign-` and the folded ISO form of the sign alone. The virama ID is `<lang>-akshara-sign-virama`. The validator computes each ID from `script` and `akshara_kind`.

The ISO form comes from [romanization.md](romanization.md) section 2. The fold:

| Mark       | Fold                                       | Example ISO | Folded             | Example ID               |
| ---------- | ------------------------------------------ | ----------- | ------------------ | ------------------------ |
| dot below  | add `x`                                    | ṭ           | `tx`               | `te-akshara-txa` (ట)     |
| dot above  | add `z`                                    | ṁ           | `mz`               | `te-akshara-sign-mz` (ం) |
| acute      | add `q`                                    | ś           | `sq`               | `te-akshara-sqa` (శ)     |
| tilde      | add `f`                                    | ñ           | `nf`               | `te-akshara-nfa` (ఞ)     |
| ring below | add `w`                                    | r̥           | `rw`               | `te-akshara-sign-rw` (ృ) |
| macron     | repeat the last letter of the folded vowel | ā, r̥̄, l̥̄     | `aa`, `rww`, `lww` | `te-akshara-sign-aa` (ా)  |

Telugu ISO 15919 does not use f, q, w, x or z, so the fold is reversible. Other letters stay the same. ḥ is `hx` (the dot below).

**Colon rule.** ISO 15919 uses a colon to keep two letters apart (romanization.md 2.1, rule 9): `k:h` is క్హ and `kh` is ఖ. An ID never has a colon. So an akshara item whose ISO form needs a colon is an error. A mark that is not in the table is an error too (for example ṟ).

### Position of the letter in W (proposal)

"Contains it" means word-initial if such a word exists (ADR-0010 section 4, rule 1). The validator does not check W, because no field names it.

| Letter or kind                                  | Allowed position in W                                          |
| ----------------------------------------------- | -------------------------------------------------------------- |
| Independent vowels                              | start of W                                                     |
| Consonants not in the rows below, and syllables | start of W; else any position if no common word starts with it |
| ళ, ణ                                            | inside or at the end of W (no word starts with them, ADR-0010) |
| ఙ, ఞ                                            | inside W, usually as part of a conjunct (see spec question 3)  |
| ఘ, ఝ, ఠ, ఢ                                      | any position; W is shown by a `present` step of the lesson     |
| Vowel signs, anusvara                           | any position                                                   |
| Visarga                                         | no W                                                           |
| Virama                                          | at the end of a loan word                                      |
| Doubled, conjunct                               | any position                                                   |

### Rare letters

The closed list: ఋ, ృ, ఘ, ఝ, ఠ, ఢ, ఙ and ఞ (curriculum A5). An akshara item whose `script` has one of them is recognition only, in every role of a step (target, choice or pair). The speaker has not answered for ఋ and ృ.

### Decodable words

A script lesson can quiz a word that no `present` step showed, if all its akshara are met (ADR-0010 section 3, rule 5). A word is a lexeme or a form that is not a `phrase` and not an `akshara`. An example is not a word. The validator splits the word at spaces and at `.`, `,`, `?` and `!`, and then into clusters. ZWJ is ignored. ZWNJ ends a cluster, so the virama shows. The clusters need these met items.

| In the word                      | Items that must be met                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| An independent vowel             | the `vowel` item                                                                                                    |
| A consonant with no sign         | the `consonant` item                                                                                                |
| A consonant with a vowel sign    | the `syllable` or `vowel-sign` item with that script; or the `consonant` item and the `vowel-sign` item of the sign |
| A consonant stack (C, virama, C) | the `doubled` or `conjunct` item of the stack; with a vowel sign, also the `vowel-sign` item                        |
| A visible virama                 | the consonant (or stack) and the `virama` item                                                                      |
| ం, ః                             | the `anusvara` item, the `visarga` item                                                                             |
| Any other character              | the word is not decodable                                                                                           |

Only `recognition`, `listening` and `matching` steps can quiz such a word. A `typing` step with an `audio` prompt can also have it as its target (ADR-0010 section 5, rule 14). For that word, a step can use only the `script`, `audio` and `romanization` facets. An akshara has no `romanization` facet. So if a step asks a decodable word on `romanization`, all its choices or pairs must be words.

## 4. Real-world fonts

The closed list of font IDs (ADR-0003, "Real-world lesson fonts"):

| ID            | Font                    | Purpose                            |
| ------------- | ----------------------- | ---------------------------------- |
| `ntr`         | NTR                     | Film titles and poster lettering   |
| `timmana`     | Timmana                 | Signage                            |
| `suravaram`   | Suravaram               | Newspaper text                     |
| `lakki-reddy` | Lakki Reddy             | Handwriting-like text              |
| `chathura`    | Chathura, ExtraBold 800 | Blocky film titles and title cards |

The primary font (Noto Sans Telugu) has no ID. It always shows first.

The app shows the examples of a "New words" step below the word (`apps/web/src/lib/player/lesson-fonts.ts`). No CSS declares these fonts, so the app shell loads none. The app reads a font when a step first shows it. It takes the file of the installed pack from the cache `ot-pack-fonts`. Then it adds the font with the `FontFace` API. It needs no network and no service worker rule. If the cache has no usable copy, the example shows in the primary font stack. Its label then ends with "(font not available)". Chathura has `size-adjust: 150%` (ADR-0003, "Chathura size"), and an end-to-end test checks its letter height.

## 5. Strict mode

Decision: ADR-0010 section 6. The pack build (bead OtherTongue-6l7.49) implements this section. It uses `lessonStates` from `packages/content-tools/src/lesson-states.ts`, which the validator also uses.

1. **Verified.** A lesson is verified if each record that it refers to is `native-verified` and each audio key of its items names an `approved` entry. The records are `new_items`, `present` items, notes and their items, quiz targets, `choices`, `pairs` and `accepts`. A form has the state of its lexeme.
2. **Report.** The lines of "Lesson states in the report" below.
3. **Repeat rule.** The build keeps the verified lessons. Then it checks each quiz ref of each kept lesson. The ref must be met in a kept earlier lesson of the same strand or in an earlier step of this lesson. A word that is decodable from the items met in those places also passes. The build leaves out a lesson that fails this check. A lesson depends only on earlier lessons, so one pass in track order is enough.
4. **Removal.** The build removes the IDs of left-out lessons from `unit.lessons` in the pack. It removes a unit with no lessons from `track.units`. A note in the pack lists only the items that the pack ships. Source files do not change.
5. **Manifest.** The field `mode` is `strict` or `alpha`.
6. **Release checks.** The strict release workflow fails on a manifest whose `mode` is `alpha`, and on a lesson with `draft: true`. It fails when strict mode leaves out a lesson of the last strict released manifest. It also fails when a pack has no released manifest, unless the release names it as a new pack (`--new-pack`). After G3, it fails when strict mode leaves out a lesson of units 1 to 9. A retired lesson does not count.
7. **Override input.** The workflow input `allow_left_out_lessons` is a comma-separated list of lesson IDs. Only the human fills it. The workflow log prints it, and the release manifest records it in the field `leftOutOverride` (a list of IDs).
   - [ADR-0014](../adr/0014-publish-only-from-a-github-release.md) section 8: v1 has no override input. The release workflow passes no `--override-lesson`. Version order compares with the last release of either mode; lesson coverage compares with the last strict release.

## 6. Validator checks

`npm run content:validate` runs these checks. An error fails the run. A warning does not. Each row has a passing and a failing fixture in `packages/content-tools/test/lessons.test.ts`. The fixtures start from a small valid course (`test/course.ts`).

The checks of ADR-0008 apply to the new records too: schema, file name, folder, language, ID uniqueness, `tags`, `sources`, reviewer roles, `superseded_by` and verification.

### Errors

| Area            | Error                                                                                                                                                                                                                                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema          | A field, value or limit of sections 1, 2 and 4 is wrong. This includes an unknown quiz type (`order`), a `recall` or `typing` step with a `script` or `romanization` prompt, an unknown font ID and a `draft` field.                                                                                                 |
| Schema          | An `akshara` lexeme has no `akshara_kind`, or another lexeme has one.                                                                                                                                                                                                                                                |
| IDs             | A course record has the wrong ID prefix, or a lexeme ID starts with one.                                                                                                                                                                                                                                             |
| Membership      | A unit or lesson is listed twice, or a listed ID is missing, of another type or of another language. A unit is in no track. A lesson is in no unit and not in `shipped-ids.json`.                                                                                                                                    |
| Text            | A track, unit or lesson file has a character of the Telugu block.                                                                                                                                                                                                                                                    |
| Refs            | A ref is missing, is not a lexeme, form or example, is of another language or is superseded. A note step names no note, a superseded note or a note of another language.                                                                                                                                             |
| Notes           | `text_en` has Telugu characters or a `{` or `}`. A `native-verified` note has no evidence for the aspect `note`.                                                                                                                                                                                                     |
| Script items    | The script does not fit the kind. The ID is not the computed ID. Two items are the same unit. The ISO form needs a colon or has a mark with no fold. The script has a joiner. A syllable and a vowel sign share a script. The item has `forms`. `tts_text` breaks the boundary rule (section 3, "Clip text frames"). |
| Quiz fields     | `prompt` equals `answer`. A listening answer is `audio`. `left` equals `right`. A recall or typing target is an example. A typing `accepts` entry is an example. A tracing target is not an akshara. A choice is the target. Two values on the screen are equal.                                                     |
| Akshara quizzes | A quiz type that the kind or a rare letter does not allow (section 3). A `gloss` or `romanization` facet on an akshara. A `recall` or `typing` target or `accepts` entry that is an akshara.                                                                                                                         |
| Order           | An item of `new_items` has no `present` step before its first quiz. A quiz ref is not met earlier in the same strand and is not decodable. A decodable word has a `gloss` facet or is in a `recall` or `tracing` step. An item is new in two lessons.                                                                |
| Typing          | A `typing` step is in a lesson whose `strand` is `speech`. A typing target is not met and has a `gloss` prompt (a word that is not met passes only as a decodable word with an `audio` prompt). A typing `accepts` entry is not met; a decodable word does not pass (ADR-0010 section 5, rule 14).                   |
| Vowel length    | A sound step holds two akshara that differ only in vowel length, and they do not both have an `approved` clip (section 3, "Short and long vowels").                                                                                                                                                                      |
| Files           | `shipped-ids.json` is not JSON.                                                                                                                                                                                                                                                                                      |

### Warnings

| Area         | Warning                                                                                                                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Script items | A script item that is not a `visarga` has no `tts_text`.                                                                                                                                                                         |
| Titles       | A `title_en` of a track, unit or lesson has a Latin-letter Telugu word (found as in the note check below).                                                                                                                       |
| Budget       | More than 3 items in `new_items`, or more than 5 in the first lesson of the track.                                                                                                                                               |
| Practice     | A new item has no scored quiz step in its lesson. `virama`, `doubled` and `conjunct` items are exempt. `tracing` and `typing` steps do not count.                                                                                |
| Practice     | No quiz target of the lesson contains a new `doubled` or `conjunct` item of the lesson. A `typing` target counts.                                                                                                                |
| Display      | `fade` or `hide` in a speech lesson.                                                                                                                                                                                             |
| Due reviews  | A matching pair has no `recognition`, `listening` or `recall` step in the track with the same target, prompt and answer facets.                                                                                                  |
| Gloss        | Two lexemes of the track have the same main gloss (the first `gloss_en` value, any case).                                                                                                                                        |
| Notes        | An item of a note step is not met before the step.                                                                                                                                                                               |
| Notes        | A Latin-letter Telugu word in `text_en` is not a spelling of an item in `items`.                                                                                                                                                 |
| Letter names | A `recognition` or `matching` step with the facets `script` and `romanization` has a word as a target. It tests little when the learner uses letter names (ADR-0010 section 5, rule 13). A step with only letters is not warned. |

**How the note check finds a Telugu word.** The check takes a word of `text_en` as Telugu in either of these cases:

- The word has an ISO 15919 mark (dot, macron, tilde or ring).
- The word has 3 letters or more, and it equals a one-word casual or ISO spelling of a lexeme or form in `content/`. The compare ignores marks and case. Script items do not count.

A word is linked if it equals a word of a spelling of an item in `items`. A title has no `items`, so no word in it is linked. The check does not find a Telugu word that is not in `content/` and has no mark. An English word that equals a Telugu spelling gives a false warning.

**Not checked.** The validator does not check the clip word W or its position (no field names it). It does not check the gloss wording of an akshara, or lesson length in minutes.

## 7. Alpha mode

Decision: [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md). This section gives the field names, the report and the test cases.

### Modes

The pack build and the validator print the lesson report. The pack build selects a mode and writes the mode and lesson flags.

| Tool                                   | Mode input      | Values            | Default                                         |
| -------------------------------------- | --------------- | ----------------- | ----------------------------------------------- |
| Pack build                             | Option `--mode` | `strict`, `alpha` | `strict`                                        |
| Validator (`npm run content:validate`) | No mode input   | Not applicable    | Reports both modes (ADR-0012 section 1, rule 5) |

1. An unknown `--mode` value stops the pack build. The exit code is 2. The message is `unknown --mode '<value>': use strict or alpha`.
2. The pack build reads no environment variable, branch name or file to select the mode.
3. Only the alpha deploy jobs pass `--mode alpha` (ADR-0012 section 7). The strict release workflow fails on a manifest with `"mode": "alpha"`.
   - [ADR-0014](../adr/0014-publish-only-from-a-github-release.md) section 3: an alpha release (pre-release, tag `vX.Y.Z-alpha.N`) passes `--mode alpha`. A strict release passes `--mode strict`.
4. The strict pack build and the strict release workflow fail if a lesson in the pack has `draft: true`.

### Fields in the pack

| Place                          | Field   | Type                    | Value                                                      |
| ------------------------------ | ------- | ----------------------- | ---------------------------------------------------------- |
| Manifest (ADR-0002)            | `mode`  | `"strict"` or `"alpha"` | The `--mode` of the build.                                 |
| Each lesson record in the pack | `draft` | boolean                 | `true` if the lesson is not verified (ADR-0010 section 6). |

1. The fields are always present in the pack, also in a strict pack.
2. The source schemas have no `draft` field. The validator rejects one (closed schema).
3. If a lesson in the pack has no `draft` field, the app shows the banner. The banner is the safe choice.
4. The pack has no draft flag for a clip. Lesson clips ship only in state `approved` (ADR-0012 section 3, rule 6).

### Lesson states in the report

For each lesson in a track, the validator prints a count line, then one line with the state in each mode. The pack build must print the same line (bead OtherTongue-6l7.49). The table gives the cases.

| Case                                                                   | Strict mode                      | Alpha mode                       |
| ---------------------------------------------------------------------- | -------------------------------- | -------------------------------- |
| Verified (section 5, rule 1)                                           | `verified`: kept, `draft: false` | `verified`: kept, `draft: false` |
| A record is `agent-checked`, or an audio key names no `approved` entry | `left out`                       | `draft`: kept, `draft: true`     |
| A ref to a `draft` record                                              | `left out`                       | `left out`                       |
| The repeat rule applies in a mode (section 5, rule 3)                  | `left out`                       | `left out`                       |

The repeat rule applies to each mode on its own. A lesson can be verified in its records and still be `left out` in strict mode.

1. A line lists each ref that is not `native-verified`, with its state. It also lists each audio key that names no `approved` entry, with the entry status or `missing`. It lists the refs that the repeat rule finds, for each mode.
2. The refs are in order of verification, lowest first: missing, `draft`, `agent-checked`. Refs with the same state are in ID order.
3. No state is a failure. The exit code depends only on the checks of section 6.
4. The first line counts the lessons that each mode keeps. Content with no lesson prints `Lessons: (none)`.

Example:

```
Lessons: 4 (a strict pack keeps 1, an alpha pack keeps 3)
  te-lesson-more: strict left out, alpha left out; not native-verified: te-akka (draft), te-amma (agent-checked); not taught in a kept lesson (strict): te-amma, te-nanna
```

**Audio entries.** The repository has no audio manifest reader yet (ADR-0009). Until one exists, the validator reports each audio key as `missing`. This is safe: the lesson stays draft. `validateContent` and `lessonStates` take the lookup as an input.

### Clips and the device voice

1. Only `approved` lesson clips ship, in both modes. An item whose clip does not ship has no clip in the pack.
2. ADR-0006 D6 rule 4 (no-audio limit) is not checked in alpha mode. The counts of D6 rule 5 are printed.
3. ADR-0006 D12 rule 4 is not checked in alpha mode. A step with an `audio` facet and no shipped clip is kept.
4. If an item in an alpha pack has no clip, the player can speak its `script` with the device voice. ADR-0006 D9 rules 1 to 5 apply. If the learner turns sound on again after the voice-check answer "No" for that voice or "I cannot hear audio", the player removes that answer. The next press of a play button asks again.
5. The "Sound steps" setting, the "Sound" switch and the reading version follow ADR-0012 section 6, rules 5 to 9. The "Sound" switch is one of the helper switches. It is in the part that scrolls of the lesson start and of each step ([design standard](../design-standard/layout-navigation.md#page-templates), template "Task"). ADR-0012 names it "the header button", because it was in the lesson header then. It has the fixed name "Sound". If the learner turns sound off on an open sound step, that step changes to the reading version at once. A step that already shows a reading version, or already has an answer, does not change. The new value applies from the next step. An open step that counts as a hint (`look-back`, section 9) can also change to the reading version. It keeps the outcome `hint` and its review record. "Continue" sends `skip`, which adds no record.

| Case                                                                                                                                                                  | What a step with an audio facet shows                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| "Sound steps" is off (set by the "Sound" switch, the voice-check answer "I cannot hear audio", or the Settings screen of bead OtherTongue-zf7, which is not built yet) | The reading version: script, romanization and meaning, with the heading "Reading version: sound is off". Not scored. "Continue" sends `skip`. |
| On, the item has no shipped clip, and the device has no Telugu voice or the voice-check answer for that voice is "No"                                                 | The reading version, with the heading "Reading version: no Telugu voice on this device". "Continue" sends `skip`.                             |
| On, the voice check passed, playback fails                                                                                                                            | "Audio is not available on this device" in a polite status region, the skip and "Show reading version"                                        |
| On, a clip or the device voice plays                                                                                                                                  | The normal step, with the skip (ADR-0010 section 5, rule 8)                                                                                   |

6. Every device-voice play control shows "Draft audio", once for each step.
7. Only steps with an audio facet have a skip. A quiz step with no audio facet has no skip.

### How the flag clears

| Flag           | Clears when                                                                                                                | Who acts                                                                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Lesson `draft` | Every record of the lesson is `native-verified` and every clip it plays is `approved`. The next pack build writes `false`. | The speaker answers. A maintainer merges the promotion PR (ADR-0008 section 10). The human commits audio review records (ADR-0009 section 6). |

The flag comes back if a record is reopened or a clip is withdrawn.

### Test cases

Cases 1 to 8 are validator fixtures in `packages/content-tools/test/lessons.test.ts` ("lesson states in strict mode and alpha mode"). Bead OtherTongue-6l7.49 adds the pack parts of cases 2, 3, 7 and 8, and cases 9 to 11. The app beads add cases 12 to 14.

1. A lesson with only `native-verified` records and `approved` clips: `verified` in both modes.
2. A lesson with one `agent-checked` record: left out in strict mode; kept with `draft: true` in alpha mode.
3. A lesson whose item has a `screened` clip: left out in strict mode. In alpha mode the lesson is kept with `draft: true`, and the clip does not ship.
4. A lesson whose item has an audio key with no audio entry: the same result as case 3.
5. A lesson with a ref to a `draft` record: left out in both modes.
6. A lesson that quizzes an item taught only in a left-out lesson: left out in both modes (repeat rule).
7. An alpha lesson with a `listening` step whose item has no clip: kept. In strict mode, the pack build refuses the step (ADR-0006 D12 rule 4).
8. A promotion of the last `agent-checked` record of a lesson: the next alpha pack writes `draft: false`. No other field of the lesson changes.
9. No `--mode` option, `--mode alpha`, `--mode strict` and `--mode beta`: strict, alpha, strict and exit code 2.
10. A manifest with `"mode": "alpha"` in the strict release workflow: the workflow fails.
11. A strict pack in which a lesson has `draft: true`: the build fails.
12. "Sound steps" off: a `listening` step shows the reading version. "Continue" gives the engine `skip`, the outcome `skipped` and no review record. The lesson completes.
13. "Sound steps" on, an item with no shipped clip, and no Telugu voice on the device: the step shows the reading version with the heading "Reading version: no Telugu voice on this device".
14. The "Sound" switch turns sound off on a `listening` step: the current step changes to the reading version. The focus stays on the switch. The Settings screen then shows "Sound steps" off. The app has no Settings screen yet, so no test checks this last sentence (bead OtherTongue-zf7).

## 8. Refreshers

A refresher is a lesson with an empty `new_items` (ADR-0010 section 8). The default placement is one refresher at the end of each stage for each strand that the stage has (curriculum section 3). So units 1 to 9 have 4 refreshers. The validator does not check the placement.

## 9. Lesson engine API

Source: `apps/web/src/lib/lesson/types.ts` and `engine.ts`. If this section and the code differ in a field name, the code is right.

```ts
createLessonEngine(compareAnswer: CompareAnswer): {
  startLesson(input: LessonInput): EngineResult;
  advance(state: EngineState, action: Action): EngineResult;
};
// EngineResult = { state: EngineState; events: EngineEvent[] }
```

| Type            | Fields                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LessonInput`   | `lesson`, `records` (lexemes with their forms, examples and notes), `dueReviews` (copies of `recognition`, `listening` or `recall` steps, never `typing`), `seed` |
| `EngineState`   | `lessonId`, `records`, `steps` (due reviews, then lesson steps), `seed`, `position`, `step` (null when complete), `results` (`step`, `item`, `outcome`)           |
| `Action`        | `continue`; `answer` with `value` (a choice ref, a typed answer, or `{ left, right }`); `skip`; `reveal`; `look-back`; `done` (tracing)                           |
| `EngineEvent`   | `lesson.started` (`lessonId`); `review`; `lesson.completed` (`lessonId`)                                                                                          |
| `review` record | `lessonId`, `item`, `quizType`, `prompt`, `answer`, `outcome` (not `skipped`)                                                                                     |

Helpers: `canContinue`, `availableActions`, `hasAudioFacet`, `scoreOf`, `resolvableDueReviews`. An action that does not fit the step returns the same state and no events. Bead OtherTongue-6l7.26 gives the stored event names and payloads.

Outcomes:

| Step                       | What happens                                                        | Outcome                                                                                                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| recognition, listening     | the target is picked; another option is picked                      | `correct`; `wrong`                                                                                                                                                                                                                                   |
| recall                     | `exact` or `variant`; `near` or `wrong`                             | `correct`; `wrong`                                                                                                                                                                                                                                   |
| recall                     | first `ambiguous`, or `wrong-script`                                | none: ask again                                                                                                                                                                                                                                      |
| recall                     | second `ambiguous`                                                  | `hint`                                                                                                                                                                                                                                               |
| typing                     | `exact` or `variant`; `near` or `wrong`                             | `correct`; `wrong`                                                                                                                                                                                                                                   |
| typing                     | `wrong-script` (a romanized answer)                                 | none: ask again. `allowRomanized` is `false`, and the answer is never `ambiguous`.                                                                                                                                                                   |
| matching                   | each pair: the first try from its left side matches; does not match | `correct`; `wrong` (one outcome and one review record for each pair)                                                                                                                                                                                 |
| any scored step            | `reveal`                                                            | `hint` (a matching pair with an outcome keeps it)                                                                                                                                                                                                    |
| any open scored step       | `look-back`                                                         | `hint`. The engine makes the review record at once. The step stays open (`hinted` in the step state). A later answer, `reveal` or `skip` makes no second record, and the outcome stays `hint`. A matching pair that already has an outcome keeps it. |
| typing                     | `reveal`, `look-back`                                               | `hint`, as for recall                                                                                                                                                                                                                                |
| a step with an audio facet | `skip`                                                              | `skipped`, no review record                                                                                                                                                                                                                          |
| tracing                    | `done`                                                              | none                                                                                                                                                                                                                                                 |

A `typing` step has the state of a `recall` step (`kind: 'recall'`, and `quiz.type` is `typing`), so the actions and the step state are the same. It has an outcome in the step state. The engine makes no review record and no `results` entry for it (ADR-0010 section 5, rule 14). So `scoreOf` does not count it. The end summary counts it apart ("typed, not scored", or "read" in a reading version), and a lesson with no scored step has no score line. The `hinted` flag still works, so a later answer keeps the outcome `hint`. A typing step with an `audio` prompt can still end with `skipped`, which also has no `results` entry.

A `recall` or `typing` step can also ask the learner to type the right answer when it ends. [Retype after a miss](#retype-after-a-miss) says when.

Review facets: a recall answer facet is `script`; a listening prompt is `audio`; a matching step uses `left` as prompt and `right` as answer.

The lesson player is in `apps/web/src/lib/player/`. It sends `look-back` when the learner presses "Back" (or makes the back gesture) on an open scored step. It does not send it for a reading version or after a playback failure. It maps each intent to a stored event with `toEventInput` (`record.ts`). A quiz type gets its answer controls by one entry in `quiz-items.ts`.

The typing item (`TypingItem.svelte`) is the recall layout with the on-screen keyboard ([keyboard.md](keyboard.md)) attached to its field. Both items share one field component. The keyboard code is in the lesson route chunk, not in the app shell. With the letter names setting on, the result of a typing step gives the names of the target, with `lang="en"`, beside the glyph (ADR-0010 section 5, rules 13 and 14). The design of the lesson player has no typing screen. So the player uses the recall layout (design bead OtherTongue-6l7.30, option C).

The matching item has one select for each left side, and the learner checks all rows at once:

1. "Check" needs a pick in every row. Two rows can have the same pick.
2. The player sends one `answer` for each row, the wrong pairs first. The engine takes no attempt on a right side that is already matched, so the other order can lose a wrong answer.
3. The engine keeps a step with a wrong pair open. The player then sends `reveal`, which closes the step and makes no record, because each pair has its outcome. So the learner has one try.
4. The learner cannot select an audio-only tile before they play it (ADR-0010 section 5, rule 12).
5. "Show answer" and "Skip this step" drop the picks that the learner did not check, so the result does not mark them.

Rules for the caller:

1. `LessonInput` holds only resolved records. Read them in one transaction through the active-pack pointer.
2. A missing lesson ref, in a step or in `new_items`: `startLesson` throws `LessonInputError` with `missingRefs`. The caller does not start. It shows the heading "We could not load this lesson." and the text "This lesson needs a content update" with the buttons "Try again" and "Back to the path", and logs the IDs.
3. A missing due-review ref: drop that step with `resolvableDueReviews` before `startLesson`.
4. A review session appends only the `review` records. No `lesson.*` event is stored. The `lessonId` of each record is the lesson of the copied step ([spaced repetition, section 6](spaced-repetition.md#review-session)).

### Retype after a miss

Decision: ADR-0010 section 10, rule 5 (amendment of 2026-12-24, bead OtherTongue-cdta.55). Bead OtherTongue-cdta.56 adds it to the engine and the player. The design standard gives the place, the look, the words, the focus and the tab order ([result bar](../design-standard/components/feedback.md#result-bar), [typed answer](../design-standard/components/input.md#typed-answer)).

The step shows the right answer, and the learner types it. This is the **retype**. It is practice.

**When.** Only a `recall` step and a `typing` step can ask for a retype. This applies in a lesson and in a review session. No setting turns it off.

| How the step ends | Retype |
| --- | --- |
| `near` or `wrong` | yes |
| `reveal` ("Show answer") | yes |
| second `ambiguous` | yes |
| `exact` or `variant` | no |
| `skip` ("Skip this step", or "Continue" in a reading version) | no |

The table also applies to a step that already counts as a hint (`hinted`). There, each of these ends gives the outcome `hint`, also a right answer and a skip. So the engine decides from the answer or the action, not from the outcome. The first `ambiguous` answer and `wrong-script` do not end the step. They ask again, as before.

**No effect on the score.** The outcome of the step stays. The retype adds no review record, no `results` entry and no event. So the schedule, `scoreOf`, the end summary, sync and the API do not change.

**What counts as right.** The engine compares the retype as it compares the first answer: the same accepted spellings, the same `accepts`, the same `allowRomanized` and the same pool. There is one difference, in the second row.

| Retype | Result |
| --- | --- |
| `exact` or `variant` | right |
| `ambiguous` with `inTarget` true: the spelling fits the target (or an `accepts` word) and another word | right, because the right answer is in view |
| `ambiguous` with `inTarget` false: the spelling fits only another word | no match |
| `near` or `wrong` | no match |
| `wrong-script`: English letters on a `typing` step | no match |
| An empty field, or only spaces and invisible characters | no match. The engine does not call `compareAnswer`. |

Each "Check" with no match is one of the 3 tries. There is no exception.

**State.** The step state gets the field `retype`. A step that asks for no retype does not have it. The other fields of the step (`attempts`, `ambiguousCount`, `lastResult`, `outcome`) keep the values of the first answer.

| Field of `retype` | Value |
| --- | --- |
| `status` | `open`, `right` (after a right retype) or `closed` (after 3 checks with no match) |
| `misses` | The number of checks with no match, 0 to 3 |
| `lastResult` | The compare result of the last retype. `null` before the first one, and after an empty field. |

**Actions.** The retype has no new action. `skip`, `reveal` and `look-back` do nothing after the step has its outcome.

| `status` | `misses` | `answer` | `continue` | Buttons of the player |
| --- | --- | --- | --- | --- |
| `open` | 0 | Right: `right`. No match: `misses` is 1. | Does nothing | "Check" |
| `open` | 1 or 2 | Right: `right`. No match: `misses` adds 1, and at 3 the status is `closed`. | Goes to the next step | "Check" and "Continue without typing" |
| `right` | 0 to 2 | Does nothing | Goes to the next step | "Continue" |
| `closed` | 3 | Does nothing | Goes to the next step | "Continue" |

"Back" shows as on each other step. `canContinue` and `availableActions` follow this table. `isOpen` is false, because the step has its outcome.

**Player.**

1. While the status is `open`, the main button is "Check", also when `canContinue` is true. Enter in the field does the same as "Check". "Continue without typing" is a quiet button that sends `continue`. It comes after the first check with no match, and it stays until the status changes.
2. The field starts empty. After a check with no match, the typed text stays, so that the learner can correct it. After `right` or `closed`, the field takes no more text.
3. The player keeps the retype text apart from the first answer. The result always quotes the first answer.
4. "Check" with an empty field also sends `answer`, with an empty text. "Continue without typing" shares one guard against a double press with the main button ("Check" or "Continue"). So a double tap on "Check" does not press "Continue without typing" or "Continue". A press that the player ignores is not a try. The player ignores the second press of a double press and a held Enter key. It also ignores Enter that ends an input method composition.
5. The right answer stays in view until the learner leaves the step. The heading of the result does not change, for example "Not quite". On a `recall` step, the result also keeps the line "Also accepted: ...". It lists the casual romanizations of the target after the first one. A `typing` step, or a target with one casual romanization, has no line.
6. After each check with no match, also the third, a text says why:
   - `near` or `wrong`: what differs, by akshara. If the result has no differences (English letters, or Telugu and English letters together): that the text does not match.
   - `ambiguous`: that the spelling is another word.
   - `wrong-script`: that the step takes Telugu letters only.
   - An empty field: to type an answer. After the third check, the field takes no more text, so an empty field then gets no reason.
7. No text gives the number of tries, and no text blames the learner.
8. After a right retype, a short text says "That is right." The step does not go on by itself.
9. On a `typing` step, the field has the on-screen keyboard again while the status is `open`. On both step types, the keyboard of the device works.
10. A sound that does not play, or a change of the "Sound" switch, does not change the retype. "Skip this step" does not show.
11. **"Back"** shows the step before. It does not send `look-back`, because the step has its outcome. When the learner returns, the retype has the same state and the same text.
12. **As an earlier step**, the step shows the first answer and its result, read only. It shows no field and no retype.
13. **"Leave lesson"** works at each time. The outcome of the step is already saved (a `typing` step has nothing to save). The retype is lost, and the lesson starts again next time.
14. The retype needs no network, and nothing stores it.

## 10. Test cases for the answer-conflict pool

Decision: ADR-0010 section 9. Tests are in `apps/web/src/lib/lesson/answers.test.ts`.

| Case                                                                        | Expected                                                                                               | Test                                                                                                                        |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| A lesson with due reviews                                                   | The due-review targets are pool entries                                                                | "holds targets and pairs, not choices, and includes the due reviews"; "gives ambiguous for a spelling of a due-review item" |
| A refresher                                                                 | The pool is the targets of the refresher only                                                          | "is only the current session: a refresher has its own pool"                                                                 |
| Forms of one lexeme                                                         | One entry                                                                                              | "holds one entry for the forms of one lexeme"                                                                               |
| A recall step with `accepts`                                                | The accepted refs count as correct and are not in `otherAcceptSets`                                    | "adds the accepts refs to the answer and removes them from the other sets"                                                  |
| An akshara and a word with the same script                                  | The akshara is not an entry                                                                            | "holds a word but not an akshara with the same script"                                                                      |
| A due-review step copied from an authored step (ADR-0010 section 7, rule 2) | The copy has the due item as target, the same facets and the same choices; the choices are not entries | "adds its target, and not its choices" (`apps/web/src/lib/srs/due.test.ts`, which also holds the copy tests)                |

## 11. Tracing UI criteria

For the tracing step UI bead (ADR-0010 section 5, rule 9):

1. No drawing library. The canvas code is in the lesson route chunk, or loads when a tracing step appears, within the CI budget.
2. The guide letter is DOM text in a `lang="te"` element, with a transparent canvas over it.
3. The canvas is `aria-hidden`, or `role="img"` with an English label.
4. "Done" is the first control of the action bar. It comes before "Back". The helper switches and "Report a problem" are the last items of the part that scrolls ([design standard](../design-standard/layout-navigation.md#page-templates), template "Task"). The keyboard reaches them before "Done".
5. Stroke colors work in light, dark and forced-colors modes.
6. The task line names the target with the meaning of its record, for example "Trace the letter aa" or "Trace the letter long o". Each target then has a different task line, also where two have one romanization. If the meaning does not have the romanization, the romanization follows it: "Trace the vowel sign aa, kaa". A learner who cannot see the glyph, or has no Telugu voice, then knows which letter it is. The "Romanization" switch does not hide it. A tracing step is not scored, so this gives away no answer.
7. "Clear" removes the strokes. It comes after "Done" in the keyboard order.

## 12. Question for the native speaker

Are suffixes such as ని, కి, లో and గారు particle lexemes or forms (ADR-0010 section 4)? Not answered. It goes into a batch (bead OtherTongue-grp). It does not block the format: a ref can name a lexeme or a form.

## Spec questions

The human accepted these 4 answers on 2026-12-08 (review of PR #98). None of them needs a new validator check.

| #   | Question                                                                                 | Answer                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | In a listening step, can the carrier word W in the clip give the answer away?            | This answer adds no new rule. The clip says the unit first, and W only repeats its sound. W is not on the screen. The linguist checks this with the frames (bead OtherTongue-grp).         |
| 2   | Does the SRS ADR state that items with no quiz are not enrolled?                         | Yes: [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) section 1, rule 5.                                                                                                             |
| 3   | ఞ in జ్ఞ sounds like "gn". Do the allowed positions mean the written letter or the sound? | The written letter, because the quiz tests reading. The linguist confirms this reading with the allowed positions in section 3, which are still proposals (bead OtherTongue-grp).          |
| 4   | Add a validator check that W is met, shown or decodable?                                 | This is not a v1 check. No field names W, and a guess from `tts_text` depends on a frame that is not confirmed. Authors and the audio review check W. A field for W is an additive change. |

## Links

- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson and quiz format, and the lesson engine
- [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md): alpha mode for draft lessons and draft audio
- [ADR-0008](../adr/0008-content-schema.md): content schema
- [curriculum.md](../curriculum.md) sections 3 and 5
- [keyboard.md](keyboard.md) section 6.4
- [romanization.md](romanization.md) section 4.1
