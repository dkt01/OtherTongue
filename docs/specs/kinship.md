# Kinship specification

**Bead:** OtherTongue-i3w.6 · **Date:** 2026-12-05 · **Status:** draft. No row is `native-verified`.

This document defines how the content model stores Telugu kin terms. It gives the path notation, the speaker conditions, the term rules and the open questions. The expected term table is in [content/fixtures/kinship-terms.json](../../content/fixtures/kinship-terms.json).

## 1. Scope and sources

- Plan section 2 says kinship is a graph, not a word list. A kin **path** and a **speaker gender** give one or more **terms**.
- The sources are `content/seed/raw/Relationships.md` (the seed list) and the batch 1 answers, parts C and D, in `content/review/2026-12-05-seed-batch.md`.
- The speaker is from Krishna District, Andhra Pradesh. Every term here is coastal Andhra usage until a second speaker says otherwise. Telangana and Rayalaseema usage is not known.
- Do not add a fact that is not in the seed list or a batch answer. Write each gap as a question (section 9).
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

`B` and `Z` can have an age prefix: `e` (older) or `y` (younger). **Provisional until B2-01 is answered.** The prefix compares the person with the **previous person on the path**. This is the working choice. The D8 answer ("always wife's older brother for man") does not say if the brother is older than the wife or older than the man.

- `F.yB` is a younger brother of the father. He can be older than the ego.
- `W.eB` is a brother of the wife who is older than the wife (provisional, see B2-01).
- `eB` at the start of a path is older than the ego. Here the previous person is the ego.

A `B` or `Z` without a prefix matches both ages.

**Effect of the B2-01 answer.** If the speaker says the brother is older than the man, the grammar does not change. The meaning of `e` and `y` in spouse paths changes, and so do the rows `W.eB`, `W.yB`, `W.eZ`, `W.yZ`, `H.eB`, `H.yB`, `H.eZ` and `H.yZ`. In that case the resolver can compare the relative with the ego for these paths through `rel_age_to_speaker`, and spouse paths need no `e` or `y` prefix. Recommendation: the ADR for the content schema (OtherTongue-i3w.7) does not freeze the meaning of `e` and `y` in spouse paths before B2-01 is answered. The field names do not depend on the answer.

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
| `F.W` | `M` | Version 1 assumes one marriage for each parent (section 8). |
| `M.H` | `F` | Version 1 assumes one marriage for each parent (section 8). |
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
| `M.B.D` (younger than ego) | mother's brother's younger daughter | మరదలు | open (B2-06) | D9 |

## 3. Conditions on a term

A rule has a path list, a condition set and a term list.

| Condition | Values | Meaning |
|---|---|---|
| `speaker` | `male`, `female`, `any` | Gender of the ego. `any` means the rule is the same for both genders. |
| `rel_age_to_speaker` | `older`, `younger`, `any` | Age of the **last** person on the path compared with the ego. Use it for cousins. |
| relative gender | from the last atom | `B`, `F`, `S`, `H` are male. `Z`, `M`, `D`, `W` are female. The path has it. |
| side | from the path | `M.…` is the maternal side. `F.…` is the paternal side. Marriage steps (`W`, `H`) mark an in-law. |

The condition `rel_age_to_speaker` compares the last person with the ego. A leading `eB`, `yB`, `eZ` or `yZ` compares the person with the ego as well. The two are the same thing. On a one-step path, the resolver rewrites the prefix into this condition, so a query `B` with `rel_age_to_speaker` = `older` matches `eB`. All other ages come from the prefixes, and they compare with the previous person on the path.

## 4. Base terms and derivation rules

The tables use the batch 1 answers. The source column gives the item. "seed" means that the seed list has the term and the batch has no item for it. A row with `speaker` = `any` and the source "seed" assumes the term is the same for both genders. The seed list does not say this (B2-08).

### 4.1 Own family

| Path | Term | Source |
|---|---|---|
| `M` | అమ్మ amma | seed |
| `F` | నాన్న nānna | seed |
| `eZ` | అక్క akka | seed |
| `yZ` | చెల్లి celli | seed |
| `eB` | అన్నయ్య annayya, అన్న anna | A9, C4 |
| `yB` | తమ్ముడు tammuḍu | seed |
| `F.F`, `M.F` | తాతయ్య tātayya, తాత tāta | C5 (`F.F`), seed (`M.F`, B2-09a) |
| `M.M` | అమ్మమ్మ ammamma | seed |
| `F.M` | నానమ్మ nānamma | seed |
| `S` | కొడుకు koḍuku | A1 |
| `S.W` | కోడలు kōḍalu | D13 |
| `D.H` | అల్లుడు alluḍu | D12 |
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
| P6 | Confirmed: a man calls his brother's son కొడుకు (D14). A man calls his sister's daughter కోడలు (D13). A woman calls her brother's daughter కోడలు (D13). D13 ended with a question mark for the woman's case. The answer was only "correct". | D13, D14 |
| P6a | Proposal, not confirmed (B2-04, B2-05): అల్లుడు for a man's sister's son and a woman's brother's son. కూతురు for a man's brother's daughter. కొడుకు and కూతురు for a woman's sister's children. | D12, D14 |

### 4.3 Cross cousins and spouse's siblings

The terms for a spouse's sibling and for a cross cousin of the same sex and relative age are the same. This pattern is the effect of cross-cousin marriage. The seed list shows it. Batch 1 confirms it for the rows below. A cousin is older or younger than the **ego**. A spouse's sibling is older or younger than the **spouse** (provisional, B2-01). The terms match only when the two ages agree.

| Relative | Male speaker | Female speaker | Source |
|---|---|---|---|
| Older female: cross cousin (`M.B.D`, `F.Z.D`) | వదిన | వదిన | D7 |
| Older female: spouse's sister | `W.eZ` వదిన | `H.eZ` వదిన | D7 |
| Older male: cross cousin (`M.B.S`, `F.Z.S`) | బావ | బావ | D8 |
| Older male: spouse's brother | `W.eB` బావ | `H.eB` బావ | D8 |
| Younger female: cross cousin | మరదలు | open (B2-06) | D9 |
| Younger female: spouse's sister | `W.yZ` మరదలు | `H.yZ` ఆడపడుచు | D9, D16 |
| Younger male: cross cousin | open (B2-06) | మరిది | D10 |
| Younger male: spouse's brother | `W.yB` బావమరిది | `H.yB` మరిది | D10, D11 |
| Brother's wife: older | వదిన (`eB.W`) | వదిన (`eB.W`) | D7 |
| Brother's wife: younger | మరదలు (`yB.W`) | open (B2-07) | D9 |
| Older sister's husband | బావ (`eZ.H`) | బావ (`eZ.H`) | D8 |
| Younger sister's husband | open (B2-02) | open (B2-02) | D8 |

Note: A7 says "బావా is correct". This can mean that బావా is the word, or that it is the call form. Do not decide yet (B2-16). The fixture keeps బావా as the seed spelling.

### 4.4 One path with many terms, one term with many paths

- One path can have more than one term. `eB` has అన్నయ్య and అన్న. `F.F` has తాతయ్య and తాత. `H` has భర్త and మొగుడు. The rule keeps the terms in an order. The order has one meaning: the speaker's everyday preference. Register (for example formal or casual) goes in the lexeme, not in the order. The speaker prefers అన్నయ్య and తాతయ్య (C4, C5). For `H`, the order భర్త, మొగుడు follows the fixture and has no confirmed preference. C2 says only that భర్త is more formal.
- One term can have more than one path. మామయ్య has `M.B`, `F.Z.H`, `W.F` and `H.F`. The fixture lists the paths of each term in one row.
- One term can have a different meaning for each speaker gender. వదిన has `W.eZ` for a man and `H.eZ` for a woman. A row for each speaker gender keeps them apart.

### 4.5 Corrections to the seed glosses

| Seed gloss | Problem | Fix | Source |
|---|---|---|---|
| మరిది: "Husband's brother's wife (younger)" | Wrong person. | Ignore this part. మరిది is a younger husband's brother for a woman. | D10 |
| బావ: "Mammayya's brother (older)" | The seed gloss says brother. | Use older son of మామయ్య or అత్తయ్య. | D8 |
| అల్లుడు: "Brother's son" | Only for a woman speaker. | Proposal: use `B.S` for a woman and `Z.S` for a man. Pending B2-04. | D12 |
| మామయ్య: "Father's brother-in-law" | Unclear. | Use `F.Z.H`. | D1 |
| పెద్దనాన్న: "Mother's brother-in-law (older)" | Unclear. | Use `M.eZ.H`. | D3 |
| మొగుడు written మెుగుడు | Spelling. | Use మొగుడు. The seed uses a different vowel sign. | agent-checked, not asked in batch 1 |

## 5. The fixture

The file is `content/fixtures/kinship-terms.json`. A person wrote it from the seed list and the batch 1 answers. Do not generate it from kinship data. The kinship resolver test loads it and checks the resolver against it.

| Field | Meaning |
|---|---|
| `terms[]` | One entry for each term: `id`, `telugu`, `iso15919`, `in_seed`, `seed_telugu`, `seed_romanization`. |
| `rows[]` | One rule: `id`, `paths[]`, `speaker`, `rel_age_to_speaker`, `terms[]`, `basis`, `cites[]`, `questions[]`, `note`. |
| `rows[].candidates[]` | Open rows only. A term that the seed list suggests but no answer confirms. |
| `queries[]` | Hand-written resolver checks: `path`, `speaker`, `rel_age_to_speaker`, `expect`, `note`. `expect` is `invalid` or a list of `{rule_path, terms}` matches. |
| `not_applicable[]` | A term and a speaker gender for which no path exists. It has a `reason`. |

The field `basis` has these values.

| Value | Meaning |
|---|---|
| `batch1` | A batch 1 answer gives the row. `cites` lists the items. |
| `seed` | Only the seed list gives the row. `cites` is `["seed"]`. This is a fourth value. The human accepts or rejects it. |
| `agent-inferred` | The linguist proposes the row by analogy. A question asks the speaker. |
| `open` | No answer exists. `terms` is empty. `candidates` lists the terms the seed list suggests. A question asks the speaker. |

Every row has `cites` or the basis `agent-inferred`. No row is `native-verified`. Only the native speaker's answer can set that state.

The resolver test (`packages/lang-te/test/kinship.test.ts`) joins a fixture term to a lexeme when `telugu` equals the lexeme `script` (ADR-0008 section 7). Two lexemes keep the seed spelling until the speaker answers: బావా (B2-16a) and మెుగుడు (`pending-mogudu-spelling`). For `kin.bava` and `kin.mogudu` only, the join also accepts `seed_telugu`. This is a temporary exception to ADR-0008 section 7. Bead OtherTongue-elgt removes it.

The `queries` section checks the lookup rules in section 6 with paths that are not rows: a prefixed path against an unprefixed rule, normalization, invalid paths and a query with no age. The resolver test must run every query.

Coverage rule: for each seed term and each speaker gender, the fixture has a row, an open row that lists the term in `candidates`, or a `not_applicable` entry. A test must check this rule.

## 6. How the model drives the family tree (Phase 4)

The family tree needs two lookups.

The resolver is in the package export `@othertongue/lang-te/kinship`. The path grammar is in `@othertongue/lang-te/kinpath`. This code does not depend on Telugu. It is in `lang-te` for now.

**Path to term.** `termsFor(rules, path, speaker, relAge?)` takes the kin rule records, a path, the speaker gender (`male` or `female`) and, optionally, the relative age (`older` or `younger`). It returns `{ ok: true, matches }` or `{ ok: false, error: { code, message } }`. Each match has `rulePath`, `relAge`, `terms[]` (ordered; each has a lexeme ID and a `use`), `basis` and `ruleId`.

1. Parse the path with the grammar in section 2.2. A path that is not in the grammar gives the error `malformed-path`.
2. Check each `W` and `H` step (section 2.3 rules 1 and 2). A wrong step gives the error `invalid-for-speaker`.
3. Normalize the path (section 2.4). If `M.S` or `F.D` is in the result, give the error `invalid-for-speaker`. If the result is the ego, give the error `no-rule`. The message says that the path is the ego.
4. On a one-step path, move the prefix into the age condition (section 3). Do this for the query and for each rule path. If the query prefix contradicts `relAge`, give the error `contradicting-rel-age`.
5. Use the rules whose `speaker` is the speaker gender or `any`. Do not use a superseded rule.
6. Match a rule path against the query path. A `B` or `Z` without a prefix, in the rule or in the query, matches both ages.
7. Keep a match if the age condition of its rule path (after step 4) is `any`, or equals the age of the query, or the query has no age. Each match shows its own age condition. A rule with the basis `open` gives an empty term list.
8. Remove each match that another match wins over. Match A wins over match B only if all of these are true:
   - A has more prefixed steps than B. Count only the steps that also have a prefix in the query.
   - At each step where the query has no prefix, A has no prefix, or A has the same prefix as B.
   - If the query has no age, the age condition of A is `any`, or equals the age condition of B.
9. If no match is left, give the error `no-rule`. The tree shows the node with no term.

If more than one match is left, the resolver returns all of them. A rule with a path that is not in the grammar, or with an age condition that contradicts its prefix, is bad data. The resolver throws an error.

**Term to paths.** `pathsFor(rules, termId, speaker)` returns every path of a term. `termId` is a lexeme ID. Each path has its age condition, its basis and its rule ID. An unknown term gives an empty list. A term that is only a candidate of an open rule also gives an empty list. The reverse index is built from the same rules. The term page and the quiz use it. The quiz can ask "who is మామయ్య?" and accept any listed path.

**Tree.** A node is a path. The edges are the steps. The tree starts at the ego and shows paths up to four steps. The tree shows the speaker gender as a switch, so a learner sees `W.eZ` for a man and `H.eZ` for a woman. An open row shows a "not known yet" mark. The ux-designer decides the layout.

Phase 4 needs these storage fields: for a rule, `paths[]`, `speaker`, `rel_age_to_speaker`, `terms[]` (ordered), `basis`, `sources[]` and `verification`. The ADR for the content schema (OtherTongue-i3w.7) decides the final names. The kinship data bead (OtherTongue-i3w.18) fills them from this document. Bead i3w.18 must not read the fixture. The fixture is the independent check, so the data and the check do not share a source.

## 7. Outside sources (fetched 2026-12-05)

Use these sources only to sharpen questions. They do not override the speaker.

| Source | What it says | Effect |
|---|---|---|
| [Wikipedia: Dravidian kinship](https://en.wikipedia.org/wiki/Dravidian_kinship) | Dravidian systems separate cross cousins (possible spouses) from parallel cousins (treated as siblings). It gives అత్తయ్య as father's sister and mother-in-law, and మామయ్య as mother's brother and father-in-law. | Agrees with P1, P3, P4, D1, D2 and D15. No row changes. |
| [Wiktionary: మరదలు](https://en.wiktionary.org/wiki/%E0%B0%AE%E0%B0%B0%E0%B0%A6%E0%B0%B2%E0%B1%81) | Wife's younger sister, or younger brother's wife. | Agrees with the rows for a man (D9). |
| [Wiktionary: వదిన](https://en.wiktionary.org/wiki/%E0%B0%B5%E0%B0%A6%E0%B0%BF%E0%B0%A8) | Older brother's wife. Spouse's older sister. The entry says she can be "older or younger than oneself" (a note about custom). Older female cross cousin. | Agrees with D7. The age note supports B2-01: it shows that the spouse's-sibling age can be compared with the spouse or with oneself. |
| [Wiktionary: బావ](https://en.wiktionary.org/wiki/%E0%B0%AC%E0%B0%BE%E0%B0%B5) | Sister's husband. No age and no cousin sense. | Not a conflict. The cousin and spouse's-brother senses come only from the speaker (D8). |
| [Wiktionary: అల్లుడు](https://en.wiktionary.org/wiki/%E0%B0%85%E0%B0%B2%E0%B1%8D%E0%B0%B2%E0%B1%81%E0%B0%A1%E0%B1%81) | Son-in-law. No nephew sense. | Supports the `agent-inferred` basis of the `Z.S` and `B.S` rows (B2-04). |

Wiktionary has no English entry for బావమరిది, మరిది or ఆడపడుచు. The Wikipedia page does not list బావ, మరదలు or వదిన. These terms rest on the speaker alone.

No row disagrees with a source. No row changed.

## 8. Limits of this version

- One region. Krishna District only.
- No half-siblings, step relatives, adoption or same-sex marriage. Step and half relations need a new atom or edge type. The normalization rules `F.W` to `M` and `M.H` to `F` assume one marriage and must change then.
- The resolver rejects `M.S` and `F.D` as invalid. Write `B` or `Z`.
- No terms for the spouse's more distant relatives (for example the spouse of the spouse's sibling). See B2-15.
- No address forms other than the call form బావా.

## 9. Open questions for native-review batch 2

Bead OtherTongue-i3w.20 turns these into the batch 2 review sheet. The IDs match the `questions` field in the fixture.

The order follows what blocks bead i3w.18. B2-01 blocks every spouse's-sibling row (8 paths). B2-02 to B2-07 block the open rows named in the fixture. B2-08 to B2-14 can wait: i3w.18 loads their rows with the current value. B2-15 to B2-19 are deferrable.

| ID | Question | Related items | Current value in the fixture |
|---|---|---|---|
| B2-01 | Your wife's brother is younger than you but older than your wife. Do you call him బావ or బావమరిది? Ask the mirror case for a woman: her husband's brother is younger than her but older than her husband. Ask the same for the wife's and the husband's sisters. A Wiktionary note on వదిన also leaves the age reference open. | D8 | The age is compared with the spouse (provisional) |
| B2-02 | What does a man call his younger sister's husband (`yZ.H`)? What does a woman call him? Does బావమరిది also mean him? Does a woman use బావమరిది? For which path? | D8, D11 | open. బావమరిది for `W.yB`, man only |
| B2-03 | Does a woman use బావ for `eZ.H`, for an older cross cousin (`M.B.S`, `F.Z.S`) and for `H.eB`? The answer to D8 explained only the man's case. | D8 | బావ, from the unqualified D8 line |
| B2-04 | అల్లుడు for `Z.S` (man) and `B.S` (woman): do you use it for these relatives in everyday speech? D12 asked a second question: is "brother's son" only for a woman? The answer did not cover it. | D12 | agent-inferred |
| B2-05 | What does a man call `B.D`? What does a woman call `Z.S` and `Z.D`? Proposal: కూతురు, కొడుకు, కూతురు, by analogy with D14. | D14 | agent-inferred |
| B2-06 | What does a man call a younger male cross cousin (`M.B.S`, `F.Z.S`)? What does a woman call a younger female cross cousin (`M.B.D`, `F.Z.D`)? Is it మరిది and మరదలు? | D9, D10 | open |
| B2-07 | What does a woman call her younger brother's wife (`yB.W`)? Is it మరదలు? | D9, seed | open. D9 gives మరదలు for a man |
| B2-08 | Do men and women use the same terms for అమ్మ, నాన్న, అక్క, చెల్లి, అన్నయ్య, తమ్ముడు, కూతురు, అమ్మమ్మ and నానమ్మ? | seed | same for both genders |
| B2-09 | Is తాతయ్య the same for the mother's father and the father's father? Is there a different word for each side? Are అమ్మమ్మ (mother's mother) and నానమ్మ (father's mother) correct for these sides only? | C5, seed | same word, sides fixed |
| B2-10 | Is మనవడు the same for `S.S` and `D.S`? Is మనవరాలు the same for `S.D` and `D.D`? Which of మనవరాలు and మనమరాలు do people say more? | D17 | both forms, no order |
| B2-11 | Is మొగుడు casual or rude? When is it correct to use it? Do people say భర్త in speech? | C2 | C2 says only that భర్త is more formal |
| B2-12 | Is ఆడపడుచు only the husband's younger sister, or any sister of the husband? What does a woman call the husband's older sister (D7 says వదిన)? | D7, D16 | `H.yZ` only |
| B2-13 | Does the age of the parent's sibling compared with the parent decide the term (పెద్దనాన్న, బాబాయ్), even if the uncle is younger than you? Do the cousins' terms use the age compared with you? | D3 to D6, D15 | age compared with the parent for uncles. Age compared with the speaker for cousins. |
| B2-14 | The seed gloss of అల్లుడు says "Brother-in-law's son". Which path is it? Is it `W.B.S` for a man and `H.B.S` for a woman? | seed | open, candidate అల్లుడు |
| B2-15 | What terms exist for the spouse's sibling's spouse (`H.B.W`, `W.Z.H`, `H.Z.H`, `W.B.W`) and for the in-law side of the parents' siblings? Deferrable. | seed | not modeled |
| B2-16 | Is బావా the word, or the call form of బావ (A7)? Which other kin terms have a different call form? Do people add గారు to in-law terms (C6: some do)? Deferrable. | A7, C6 | A7 not decided |
| B2-17 | Is ఆడది rude, neutral or old-fashioned? Lives only on the batch 2 sheet. Not a kin-path question. | core entry list FAM-09 | Not known |
| B2-18 | Are దోస్త్ and బామ్మ used in speech? Lives only on the batch 2 sheet. | core entry list FAM-17, FAM-22 | Not known |
| B2-19 | Is అత్త or అత్తయ్య used in speech, and for which relatives? Lives only on the batch 2 sheet. | core entry list FAM-23 | Not known |
