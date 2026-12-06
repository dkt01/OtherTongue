# Kinship specification

**Bead:** OtherTongue-i3w.6 · **Date:** 2026-12-05 · **Status:** draft. No row is `native-verified`.

This document defines how the content model stores Telugu kin terms. It gives the path notation, the speaker conditions, the term rules and the open questions. The expected term table is in [content/fixtures/kinship-terms.json](../../content/fixtures/kinship-terms.json).

## 1. Scope and sources

- Plan section 2 says kinship is a graph, not a word list. A kin **path** and a **speaker gender** give one or more **terms**.
- The sources are `content/seed/raw/Relationships.md` (the seed list) and the batch 1 answers, parts C and D, in `content/review/2026-12-05-seed-batch.md`.
- The speaker is from Krishna District, Andhra Pradesh. Every term here is coastal Andhra usage until a second speaker says otherwise. Telangana and Rayalaseema usage is not known.
- Do not add a fact that is not in the seed list or a batch answer. Write each gap as a question (section 8).
- The seed list has spelling errors. The fixture uses the spelling that batch 1 part A confirmed (for example కొడుకు, కోడలు, మనవడు). The fixture keeps the seed spelling in `seed_telugu`.

## 2. Path notation

A path starts at the **ego** (the speaker) and goes one step at a time to the relative.

### 2.1 Atoms

| Atom | Meaning | Gender of the person |
|---|---|---|
| `M` | mother | female |
| `F` | father | male |
| `B` | brother | male |
| `Z` | sister | female |
| `S` | son | male |
| `D` | daughter | female |
| `H` | husband | male |
| `W` | wife | female |

`B` and `Z` can have an age prefix: `e` (older) or `y` (younger). The prefix compares the person with the **previous person on the path**. It does not compare the person with the ego.

- `F.yB` is a younger brother of the father. He can be older than the ego.
- `W.eB` is a brother of the wife who is older than the wife (see D8).
- `eB` at the start of a path is older than the ego.

A `B` or `Z` without a prefix matches both ages.

### 2.2 Grammar

```ebnf
path    = step , { "." , step } ;
step    = sibling | atom ;
sibling = [ age ] , ( "B" | "Z" ) ;
age     = "e" | "y" ;
atom    = "M" | "F" | "S" | "D" | "H" | "W" ;
```

The text form is ASCII, upper case for atoms and lower case for `e` and `y`. A path has no spaces. The ego has the empty path. The fixture does not use the empty path.

### 2.3 Rules for a valid path

1. A `W` step needs a male previous person. For the first step, the ego is male.
2. An `H` step needs a female previous person. For the first step, the ego is female.
3. Write a sibling with `B` or `Z`. Do not write `M.S` or `F.D`: they can also mean the ego.
4. Write a half-sibling or a step relative with the same atoms. This document does not cover them.
5. This document does not cover same-sex marriage. A path `W.F` is for a male speaker. A path `H.F` is for a female speaker.
6. The age prefix does not go on `S` or `D`. Use the condition `rel_age_to_speaker` (section 3).

### 2.4 Normalization

A resolver must reduce a path before it looks up a term. Apply these rules until none applies.

| Pattern | Result | Reason |
|---|---|---|
| `F.W` | `M` | One marriage for each parent. |
| `M.H` | `F` | One marriage for each parent. |
| `W.H`, `H.W` | the ego | A spouse of a spouse is the ego. |

The resolver does not reduce other patterns. Phase 4 can add more rules if a native speaker confirms them.

### 2.5 Examples

| Path | Meaning | Term (male speaker) | Term (female speaker) | Source |
|---|---|---|---|---|
| `M.B` | mother's brother | మామయ్య | మామయ్య | D1 |
| `F.yB` | father's younger brother | బాబాయ్ | బాబాయ్ | D5 |
| `W.eZ` | wife's older sister | వదిన | not a valid path | D7 |
| `H.eB` | husband's older brother | not a valid path | బావ | D8 |
| `M.eZ.H` | mother's older sister's husband | పెద్దనాన్న | పెద్దనాన్న | D3 |
| `M.B.D` (younger than ego) | mother's brother's younger daughter | మరదలు | open (B2-05) | D9 |

## 3. Conditions on a term

A rule has a path list, a condition set and a term list.

| Condition | Values | Meaning |
|---|---|---|
| `speaker` | `male`, `female`, `any` | Gender of the ego. `any` means the rule is the same for both genders. |
| `rel_age_to_speaker` | `older`, `younger`, `any` | Age of the **last** person on the path compared with the ego. Use it for cousins. |
| relative gender | from the last atom | `B`, `F`, `S`, `H` are male. `Z`, `M`, `D`, `W` are female. The path has it. |
| side | from the path | `M.…` is the maternal side. `F.…` is the paternal side. Marriage steps (`W`, `H`) mark an in-law. |

The condition `rel_age_to_speaker` is the only place where the age of the relative is compared with the ego. All other ages come from the `e` and `y` prefixes.

## 4. Base terms and derivation rules

The tables use the batch 1 answers. The source column gives the item. "seed" means that the seed list has the term and the batch has no item for it.

### 4.1 Own family

| Path | Term | Source |
|---|---|---|
| `M` | అమ్మ amma | seed |
| `F` | నాన్న nānna | seed |
| `eZ` | అక్క akka | seed |
| `yZ` | చెల్లి celli | seed |
| `eB` | అన్నయ్య annayya, అన్న anna | A9, C4 |
| `yB` | తమ్ముడు tammuḍu | seed |
| `F.F`, `M.F` | తాతయ్య tātayya, తాత tāta | C5 |
| `M.M` | అమ్మమ్మ ammamma | seed |
| `F.M` | నానమ్మ nānamma | seed |
| `S` | కొడుకు koḍuku | A1 |
| `D` | కూతురు kūturu | seed |
| `S.D`, `D.D` | మనవరాలు manavarālu, మనమరాలు manamarālu | D17 |
| `S.S`, `D.S` | మనవడు manavaḍu | A3 |
| `W` (male speaker) | భార్య bhārya | seed |
| `H` (female speaker) | భర్త bharta, మొగుడు moguḍu | C2 |

### 4.2 Parallel and cross relatives

A **parallel** relative is a child of the parent's same-sex sibling (`F.B`, `M.Z`). A **cross** relative is a child of the parent's opposite-sex sibling (`F.Z`, `M.B`).

| Rule | Statement | Source |
|---|---|---|
| P1 | A parallel cousin has the sibling term. The age compared with the ego chooses it: అన్నయ్య or అన్న (older boy), తమ్ముడు (younger boy), అక్క (older girl), చెల్లి (younger girl). | D15 |
| P2 | The spouse of a parent's sibling has the term of the matching blood relative on the other side. Examples: `F.eB.W` is పెద్దమ్మ (like `M.eZ`). `M.eZ.H` is పెద్దనాన్న (like `F.eB`). | D3, D4, D5, D6 |
| P3 | The spouse of a cross relative has the term of the other cross relative. `M.B.W` is అత్తయ్య (like `F.Z`). `F.Z.H` is మామయ్య (like `M.B`). | D1, D2 |
| P4 | A parent-in-law has the term of a cross relative. `W.F` and `H.F` are మామయ్య. `W.M` and `H.M` are అత్తయ్య. | D1, D2 |
| P5 | The age prefix on a parent's sibling decides the term: `eB` and `eZ` give పెద్ద-, `yB` and `yZ` give బాబాయ్ and పిన్ని. | D3 to D6 |
| P6 | A man calls the child of his brother like his own child. He calls the child of his sister అల్లుడు (son) or కోడలు (daughter). A woman does the same with the sexes of the siblings swapped. | D12, D13, D14 |

### 4.3 Cross cousins and spouse's siblings

The terms for a spouse's sibling and for a cross cousin of the same sex and relative age are the same. This pattern is the effect of cross-cousin marriage. The seed list shows it. Batch 1 confirms it for the rows below.

| Relative | Male speaker | Female speaker | Source |
|---|---|---|---|
| Older female: cross cousin (`M.B.D`, `F.Z.D`) | వదిన | వదిన | D7 |
| Older female: spouse's sister | `W.eZ` వదిన | `H.eZ` వదిన | D7 |
| Older male: cross cousin (`M.B.S`, `F.Z.S`) | బావ | బావ | D8 |
| Older male: spouse's brother | `W.eB` బావ | `H.eB` బావ | D8 |
| Younger female: cross cousin | మరదలు | open (B2-05) | D9 |
| Younger female: spouse's sister | `W.yZ` మరదలు | `H.yZ` ఆడపడుచు | D9, D16 |
| Younger male: cross cousin | open (B2-05) | మరిది | D10 |
| Younger male: spouse's brother | `W.yB` బావమరిది | `H.yB` మరిది | D10, D11 |
| Brother's wife: older | వదిన (`eB.W`) | వదిన (`eB.W`) | D7 |
| Brother's wife: younger | మరదలు (`yB.W`) | open (B2-06) | D9, seed |
| Older sister's husband | బావ (`eZ.H`) | బావ (`eZ.H`) | D8 |
| Younger sister's husband | open (B2-01) | open (B2-01) | D8 |

Note: బావ is the term. The call form is బావా (A7). Do not store the vocative as a separate term. Store it as a form of the lexeme.

### 4.4 One path with many terms, one term with many paths

- One path can have more than one term. `eB` has అన్నయ్య and అన్న. `F.F` has తాతయ్య and తాత. `H` has భర్త and మొగుడు. The rule keeps the terms in an order. The first term is the one the speaker prefers (C4, C5). For `H`, భర్త is first because it is more formal (C2). The register of each term goes in the lexeme.
- One term can have more than one path. మామయ్య has `M.B`, `F.Z.H`, `W.F` and `H.F`. The fixture lists the paths of each term in one row.
- One term can have a different meaning for each speaker gender. వదిన has `W.eZ` for a man and `H.eZ` for a woman. A row for each speaker gender keeps them apart.

### 4.5 Corrections to the seed glosses

| Seed gloss | Problem | Fix | Source |
|---|---|---|---|
| మరిది: "Husband's brother's wife (younger)" | Wrong person. | Ignore this part. మరిది is a younger husband's brother for a woman. | D10 |
| బావ: "Mammayya's brother (older)" | The seed gloss says brother. | Use older son of మామయ్య or అత్తయ్య. | D8 |
| అల్లుడు: "Brother's son" | Only for a woman speaker. | Use `B.S` for a woman and `Z.S` for a man. | D12 |
| మామయ్య: "Father's brother-in-law" | Unclear. | Use `F.Z.H`. | D1 |
| పెద్దనాన్న: "Mother's brother-in-law (older)" | Unclear. | Use `M.eZ.H`. | D3 |
| మొగుడు written మెుగుడు | Spelling. | Use మొగుడు. The seed uses a different vowel sign. | seed |

## 5. The fixture

The file is `content/fixtures/kinship-terms.json`. A person wrote it from the seed list and the batch 1 answers. Do not generate it from kinship data. The kinship resolver test loads it and checks the resolver against it.

| Field | Meaning |
|---|---|
| `terms[]` | One entry for each term: `id`, `telugu`, `iso15919`, `in_seed`, `seed_telugu`, `seed_romanization`. |
| `rows[]` | One rule: `id`, `paths[]`, `speaker`, `rel_age_to_speaker`, `terms[]`, `basis`, `cites[]`, `questions[]`, `note`. |
| `rows[].candidates[]` | Open rows only. A term that the seed list suggests but no answer confirms. |
| `not_applicable[]` | A term and a speaker gender for which no path exists. It has a `reason`. |

The field `basis` has these values.

| Value | Meaning |
|---|---|
| `batch1` | A batch 1 answer gives the row. `cites` lists the items. |
| `seed` | Only the seed list gives the row. `cites` is `["seed"]`. |
| `agent-inferred` | The linguist proposes the row by analogy. A question asks the speaker. |
| `open` | No answer exists. `terms` is empty. A question asks the speaker. |

Every row has `cites` or the basis `agent-inferred`. No row is `native-verified`. Only the native speaker's answer can set that state.

Coverage rule: for each seed term and each speaker gender, the fixture has a row, an open row that lists the term in `candidates`, or a `not_applicable` entry. A test must check this rule.

## 6. How the model drives the family tree (Phase 4)

The family tree needs two lookups.

**Path to term.** `terms_for(path, speaker_gender, rel_age?)` returns an ordered list of terms.

1. Parse the path with the grammar in section 2.2. Reject an invalid path.
2. Normalize the path (section 2.4).
3. Find the rules whose `speaker` is the speaker gender or `any`.
4. Match a rule path against the path. A `B` or `Z` without a prefix in the rule matches `eB`, `yB`, `eZ` and `yZ`.
5. Keep the rules whose `rel_age_to_speaker` is `any` or equal to `rel_age`. If the rule needs `rel_age` and the caller gives none, return all matches, each with its age condition.
6. If two rules match, the rule with more prefixed steps wins.
7. If no rule matches, return an empty list. The tree shows the node with no term.

**Term to paths.** `paths_for(term, speaker_gender)` returns every path of the term, with its conditions. The reverse index is built from the same rules. The term page and the quiz use it. The quiz can ask "who is మామయ్య?" and accept any listed path.

**Tree.** A node is a path. The edges are the steps. The tree starts at the ego and shows paths up to four steps. The tree shows the speaker gender as a switch, so a learner sees `W.eZ` for a man and `H.eZ` for a woman. An open row shows a "not known yet" mark. The ux-designer decides the layout.

Phase 4 needs these storage fields: for a rule, `paths[]`, `speaker`, `rel_age_to_speaker`, `terms[]` (ordered), `basis`, `sources[]` and `verification`. The ADR for the content schema (OtherTongue-i3w.7) decides the final names. The kinship data bead (OtherTongue-i3w.18) fills them from this document and the fixture.

## 7. Limits of this version

- One region. Krishna District only.
- No half-siblings, step relatives, adoption or same-sex marriage.
- No terms for the spouse's more distant relatives (for example the spouse of the spouse's sibling). See B2-15.
- No address forms other than the call form బావా.

## 8. Open questions for native-review batch 2

Bead OtherTongue-i3w.20 turns these into the batch 2 review sheet. The IDs match the `questions` field in the fixture.

| ID | Question | Related items | Current value in the fixture |
|---|---|---|---|
| B2-01 | What does a man call his younger sister's husband (`yZ.H`)? What does a woman call him? | D8 | open |
| B2-02 | Does a woman use బావ for `eZ.H`, for an older cross cousin (`M.B.S`, `F.Z.S`) and for `H.eB`? The answer to D8 explained only the man's case. | D8 | బావ, from the unqualified D8 line |
| B2-03 | అల్లుడు for `Z.S` (man) and `B.S` (woman): do you use it for these relatives in everyday speech? D12 asked a second question: is "brother's son" only for a woman? The answer did not cover it. | D12 | అల్లుడు |
| B2-04 | What does a man call `B.D`? What does a woman call `Z.S` and `Z.D`? Proposal: కూతురు, కొడుకు, కూతురు, by analogy with D14. | D14 | agent-inferred |
| B2-05 | What does a man call a younger male cross cousin (`M.B.S`, `F.Z.S`)? What does a woman call a younger female cross cousin (`M.B.D`, `F.Z.D`)? | D9, D10 | open |
| B2-06 | Does a woman call her younger brother's wife (`yB.W`) మరదలు? | D9, seed | మరదలు, from the seed gloss |
| B2-07 | Does బావమరిది also mean the younger sister's husband (`yZ.H`)? Does a woman use the word? For which path? | D11 | `W.yB` for a man only |
| B2-08 | Do men and women use the same sibling terms (అక్క, చెల్లి, అన్నయ్య, తమ్ముడు)? | seed | same for both genders |
| B2-09 | Is తాతయ్య the same for the mother's father and the father's father? Is there a different word for each side? Are అమ్మమ్మ (mother's mother) and నానమ్మ (father's mother) correct for these sides only? | C5, seed | same word, sides fixed |
| B2-10 | Is మనవడు the same for `S.S` and `D.S`? Is మనవరాలు the same for `S.D` and `D.D`? Which of మనవరాలు and మనమరాలు do people say more? | D17 | both forms, no order |
| B2-11 | Is మొగుడు casual or rude? When is it correct to use it? Do people say భర్త in speech? | C2 | the answer says only that భర్త is more formal |
| B2-12 | Is ఆడపడుచు only the husband's younger sister, or any sister of the husband? What does a woman call the husband's older sister (D7 says వదిన)? | D7, D16 | `H.yZ` only |
| B2-13 | Does the age of the parent's sibling compared with the parent decide the term (పెద్దనాన్న, బాబాయ్), even if the uncle is younger than you? Do the cousins' terms use the age compared with you? | D3 to D6, D15 | age compared with the parent for uncles. Age compared with the speaker for cousins. |
| B2-14 | The seed gloss of అల్లుడు says "Brother-in-law's son". Which path is it? | seed | not modeled |
| B2-15 | What terms exist for the spouse's sibling's spouse (`H.B.W`, `W.Z.H`, `H.Z.H`, `W.B.W`) and for the parents' siblings' spouses on the in-law side? | seed | not modeled |
| B2-16 | Which kin terms have a different call form than the reference form (like బావ and బావా)? | A7 | only బావా |
