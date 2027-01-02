# ADR-0021: Design token architecture: core, language skin and festival skin

- **Status:** Proposed
- **Date:** 2026-12-23
- **Deciders:** Project owner (human approver); architect-frontend (decision record); skeptic (consult)
- **Bead:** OtherTongue-cdta.7 (epic OtherTongue-cdta)
- **Decision record:** in the design field of the bead, revision 2. The skeptic answered on 2026-12-23. The human gave the 2 scope answers in chat on 2026-12-23 (see "Context"). The human accepted the record in chat on 2026-12-23 (the record, section "Acceptance"). That is not an acceptance of this ADR. Section 7 lists where this text differs from the record.
- **Spec:** none. The [design standard](../design-standard/README.md) holds the token names, the values, the pair list and the recipe. This ADR links to its chapters.
- **Corrected 2027-01-01** (bead OtherTongue-cdta.36): the festival token file and `data-festival` are in alpha.3. The human decided this on 2026-12-24 (section 3, rule 5). The correction changes section 2.1 (item 5), section 3 (rule 5), section 4 (case (f) and rule 4), the 2 tables of section 6, and one follow-up line. Approval of the text is pending: the human approves it at the merge of the PR of that bead.
- **Relation to other ADRs:** This ADR amends no ADR. It uses the `otTheme` copy of [ADR-0002](0002-offline-storage-and-sync.md), the Telugu font stack and line height of [ADR-0003](0003-telugu-fonts.md), and the `packages/` folder of [ADR-0001](0001-technology-stack.md).

## Context

The human selected the redesign option B "Word path" on 2026-12-23, with 3 rules. One rule is: the tokens are split into core, language skin and festival skin before the redesign is built. The [design standard](../design-standard/README.md) (bead OtherTongue-cdta.3) decides the token names and the values. It does not decide the code structure: that is its open decision [A1](../design-standard/changing-the-standard.md#open-decisions). This ADR decides A1.

A token is a named value. In the app, a token is a CSS custom property on the root element ([Tokens](../design-standard/tokens.md)).

Facts of the app on 2026-12-23:

1. `apps/web/src/app.css` has 22 global custom properties with short names (`--bg`, `--accent`, `--te`, `--radius`). About 350 `var()` calls read them, in 6 style files, 25 components and 3 TypeScript files. The review portal (`/review`) is a part of `apps/web` and reads the same names.
2. The dark values are in `app.css` 2 times. A unit test checks that the 2 lists are equal.
3. Some components have private properties with no prefix. `KeyboardPanel.svelte` has 26: its style rules declare 21, and a Svelte `style:` directive sets each of the other 5.
4. The server sends `default-src 'self'`. Thus an inline `<style>` element and a `style` attribute in markup do not work.
5. No document lists the oldest browsers that the app supports ([D20](../design-standard/changing-the-standard.md#open-decisions)).

These are the forces:

1. **A wrong override must be an error.** With 3 layers, a skin can change a core value by accident. A script must find this.
2. **Stage 0 blocks the redesign.** The rename changes most style files, so no other web bead of the redesign can run beside it. It must be small and mechanical, and the learner must see no change.
3. **Low-end phones and offline use.** The first paint must have the correct colors with no script and no network.
4. **A recipe makes each palette.** The human decided that the Telugu palette is also recipe output, and that the recipe is in release 0.1.0-alpha.3 ("alpha.3" in this ADR).

The human answered these points. This ADR applies them.

| Date | Answer |
|---|---|
| 2026-12-23 (beads OtherTongue-cdta.1 and OtherTongue-cdta.5) | Option B, with the 3 rules: a recipe in code makes the palette and CI checks each pair; each language gives the count of tile columns; the token split is stage 0. |
| 2026-12-23 (bead OtherTongue-cdta.6, question 2) | Question: use the Telugu colors of the mockups as fixed values, and code the recipe later? Selected: "Recipe output instead". The text of that choice: "Telugu colors will differ from the mockups and the recipe must be built first. Alpha.3 very likely misses today." |
| 2026-12-23 (bead OtherTongue-cdta.6, question 3) | Question: can stage 0 start when the decision record is accepted, while the ADR text follows? Selected: "Yes, start on record (Recommended)". |

In this ADR, **stage 0** is the work of bead OtherTongue-cdta.10: the rename with no change that the learner sees. The standard also gives the token data, the generated tables and the pair check to stage 0. Bead OtherTongue-cdta.21 builds those parts (section 6).

## Decision

Each design token has one owner layer. The letter in its name says which files can set it: `c` core, `s` language skin, `f` festival skin. A CI check reads the names. The values are in 2 style files of the app, and the 3 festival colors are in a third file (section 2.1, item 5). Bead OtherTongue-cdta.10 writes the 2 files by hand. Bead OtherTongue-cdta.21 builds the token data, the palette recipe and the generator. Bead OtherTongue-cdta.11 puts the generator output into the same 2 files.

## 1. Owner rule and names

1. **Name.** A token name is `--<c|s|f>-<group>-<role>[-<variant>]`.
   - It has only lowercase ASCII letters, digits and hyphens.
   - A part is the text between 2 hyphens. The group is 1 part, the role is 1 part, and the variant is 1 part or 2 parts. Thus a name has at most 4 parts after the letter.
   - The group is one of the 12 groups of the standard ([Tokens](../design-standard/tokens.md#names)). The standard keeps the fourth part for a state, and version 1 has no state token.
   - Examples: `--c-space-4`, `--s-color-deco-2`, `--c-shape-radius-card`, `--f-color-1`.
2. **Owner.** Only a file of the owner sets a token. This applies in the light theme, in the dark theme and with forced colors. Thus the layers have no override order, the style files have no `@layer` for tokens, and the name check has no exception.
3. **Theme.** A theme owns no token. It selects 1 of the values that the owner gave.
4. **Motion.** Each motion token and each easing token is `c`. Thus reduced motion is core only.
5. **Settings.** A setting changes root attributes only. No setting writes a token value.
6. **Components.** A component reads tokens. It sets only private properties, and their names start with `--_` (`--_panel`). The standard says where a private property gets its value ([Components](../design-standard/components/README.md#rules-for-each-component), rule 1). An old private name with no prefix stays until a bead restyles its component (section 4, case (d)).
7. **Rename.** A rename has no alias. The PR that renames a token changes each use.
8. **Festival.** In the standard, a festival skin sets only `--f-color-1` to `--f-color-3`. It changes no `c` color and no `s` color ([Festivals](../design-standard/festivals.md#what-a-festival-skin-has)). The state of that chapter is "proposal". Thus a festival renames no token. A later change of the standard can let a festival change a `c` or `s` color. That token then changes its owner, and thus its name. The rename with no alias is then an accepted cost.

The group `motif` is the id of a drawing file, not a custom property ([Tokens](../design-standard/tokens.md#names), rule 7). Thus the token files hold names of the other 11 groups.

## 2. Where the values are

### 2.1 The 2 token files

1. `apps/web/src/tokens/core.css` declares only `--c-*` tokens.
2. `apps/web/src/tokens/skin-te.css` declares only `--s-*` tokens.
3. These 2 paths do not change when the files become generator output (section 2.3).
4. The 2 files are static files of the app shell. They are in the initial CSS, so the first paint has each value, with no script and with no network. The CSS budget of `scripts/check-bundle-size.mjs` applies to them.
5. A third file, `apps/web/src/tokens/festival-<lang>.css`, declares only `--f-*` tokens. Bead OtherTongue-cdta.36 adds it ([festival spec](../specs/festivals.md), section 10). It is in the initial CSS. It is not generator output: a person writes the 3 colors of each festival skin. An `--f-*` token has a value only where `data-festival` names its skin (section 3, rule 5).

### 2.2 Stage 0: written by hand

Bead OtherTongue-cdta.10 writes the 2 files by hand. They hold each `c` token and each `s` token of version 1 of the standard: about 140 names (110 `c` and 30 `s` on 2026-12-23). They hold no `f` token.

| Token | Value in stage 0 |
|---|---|
| It replaces an old name | The value of today |
| A new skin color (16 names) | The value of the old color with the nearest role. A shadow color is transparent (`#00000000`) |
| Each other new token | The value of the standard |

Rules:

1. Thus each color that a rule reads in stage 0 has the value that the same rule has on `main`. A page of stage 1 that merges before bead OtherTongue-cdta.11 keeps the colors of today. Rule 6 gives the one exception.
2. The 16 new skin colors are `--s-color-card`, `-line-soft`, `-accent-text`, `-track`, `-second`, `-second-soft`, `-deco`, `-deco-2`, `-deco-line`, `-deco-soft`, `-key-fn`, `-accent-faint`, `-second-faint`, `-shadow`, `-shadow-2` and `-shadow-3`. The PR of bead OtherTongue-cdta.10 lists the value of each one.
3. Four old names have 2 or more roles: `--bg`, `--accent`, `--line` and `--radius`. Bead OtherTongue-cdta.10 selects the role of each use and gives the map in its PR. Rule 5 decides the focus rings.
4. Stage 0 has all the names for this reason. The beads of stage 1 (OtherTongue-cdta.12, OtherTongue-cdta.13, OtherTongue-cdta.15, OtherTongue-cdta.17) read each token group, and they must not edit the token files.
5. **Focus rings.** A focus ring reads `--accent` today. In stage 0 it reads `--s-color-accent`, so its color does not change. The keyboard has a private `--focus` with its own value. That name stays in the list of old names (section 4, case (d)). The bead that restyles a component moves its ring to `--c-color-focus` (section 6).
6. **Exception to rule 1: the focus color and the scrim.** `--c-color-focus` and `--c-color-scrim` are new core tokens, so they have the values of the standard. No rule reads them in stage 0: each sheet of today writes its scrim color as a number. A rule of stage 1 that reads one of them shows the color of the standard, not the color of today.

**The name map of stage 0.** The standard has the same map with the names of the mockups ([Tokens](../design-standard/tokens.md#names-of-the-mockups-and-of-the-app-before-stage-0)). If that chapter and this table differ, the chapter is correct. The one exception is a focus ring: rule 5 decides it. The chapter maps the keyboard `--focus` to `--c-color-focus`. That is the name after the restyle, not the name of stage 0. "By role" names a second role that a use of the old name can have. Bead OtherTongue-cdta.10 decides each use (rule 3).

| Name today | Name of the standard |
|---|---|
| `--bg` | `--s-color-bg`. By role: `--s-color-card` |
| `--fg` | `--s-color-text` |
| `--muted` | `--s-color-text-muted` |
| `--surface` | `--s-color-surface` |
| `--line` | `--s-color-line`. By role: `--s-color-line-soft` |
| `--accent` | `--s-color-accent`. By role: `--s-color-accent-text`. A focus ring: `--s-color-accent` (rule 5) |
| `--on-accent` | `--s-color-on-accent` |
| `--selected` | `--s-color-accent-soft` |
| `--ok`, `--ok-bg` | `--c-color-ok`, `--c-color-ok-fill` |
| `--bad`, `--bad-bg`, `--bad-text` | `--c-color-wrong`, `--c-color-wrong-fill`, `--c-color-wrong-text` |
| `--warn`, `--warn-bg` | `--c-color-draft`, `--c-color-draft-fill` |
| `--radius` | By role: `--c-shape-radius-card`, `-medium`, `-small`, `-key`, `-control`, `-chip` |
| `--te` | `--s-script-size-min` |
| `--te-mid`, `--te-big`, `--te-huge` | `--c-script-size-list`, `--c-script-size-grid`, `--c-script-size-hero` |
| `--font-ui` | `--c-type-font` |
| `--font-te` | `--s-script-font` |

`--s-script-font` of Telugu is the font stack of ADR-0003, and `--s-script-leading` is 1.8 or more (ADR-0003, "CSS and headers", rules 2 and 4).

### 2.3 From bead OtherTongue-cdta.11: generator output

1. A generator writes the 2 token files. They stay in git, so a PR shows each changed value. CI fails if a file is old: it is not equal to a new run of the generator.
2. The sources are these files. Bead OtherTongue-cdta.21 makes them.

| Source | Content |
|---|---|
| `packages/design-tokens/tokens/tokens.json` | Each token: name, owner, use, the core values, the forced-colors value |
| `packages/design-tokens/tokens/pairs.json` | The pair list |
| `packages/design-tokens/src/recipe.ts` | The palette recipe ([Recipe](../design-standard/color/recipe.md)) |
| `packages/lang-te/skin/skin.json` | The inputs of the Telugu skin: the 4 palette inputs, the 5 script values, the count of tile columns |

3. `packages/design-tokens` is a build tool. No code of it runs in the app.
4. **Hex only.** A color value is a hex color with 6 or 8 digits. The one other color value is a system color in a forced-colors block. The files do not use `light-dark()`, `color-mix()` or `oklch()`, because the browser list is open (D20).
5. From the merge of bead OtherTongue-cdta.21, the token data is the source of each value of the standard. A build then generates the tables of the standard in `docs/design-standard/reference/`. Until that merge, the tables in the chapters are the source. A generated table is not a proof of the recipe (section 5, item 5).

### 2.4 Forced colors

1. **Core decides the value.** The core data gives the forced-colors value of each token that has one in the standard ([Color](../design-standard/color/README.md#color-tokens), column "Forced colors"). A skin has no input for it.
   - 30 of the 36 color tokens get a system color: the 9 core colors, and the 21 skin colors that are not shadow colors. Item 6 gives the value of the scrim.
   - The 2 elevation tokens get the keyword `none`. Thus no shadow shows with forced colors, and a shadow color needs no value there.
   - The 3 shadow colors and the 3 festival colors get no forced-colors value. The generator writes no forced-colors declaration for these 6 tokens. Each festival drawing is hidden with forced colors ([Forced colors](../design-standard/color/README.md#forced-colors), rule 9).
2. **The file of the owner holds the value.** The generator writes it into `core.css` for a `c` token and into `skin-te.css` for an `s` token. In each file, the block `@media (forced-colors: active)` is the last block.
3. Reason: a `:root` rule of core cannot replace a value that `:root[data-skin='te']` sets, because the skin selector is more specific.
4. For the same reason, the selector of a forced-colors block must win against each theme block of its file. The forced-colors test of bead OtherTongue-cdta.11 (Playwright with `forcedColors: 'active'`) runs in the light and the dark theme.
5. Stage 0 adds no forced-colors block for tokens: the app has none today. Bead OtherTongue-cdta.11 adds the 2 blocks.
6. **The scrim.** The standard gives `--c-color-scrim` the forced-colors value "Canvas, at 70% opacity". That value is not one system color, and section 2.3, item 4 permits no `color-mix()`. Thus the forced-colors value of the token is `Canvas`, with no opacity. The sheet component gives its scrim layer an opacity of 70% in its own forced-colors rule. The bead that moves a sheet to `--c-color-scrim` adds that rule and a test for it (section 6).
7. **The scrim on `::backdrop`.** This item applies also with no forced colors. In an older browser, `::backdrop` does not inherit a custom property from the root element. The scrim is then transparent. Thus each `var()` that reads `--c-color-scrim` in a `::backdrop` rule has a fallback value.
   - The fallback is `#0000008C`: `var(--c-color-scrim, #0000008C)`. It is a copy of the value of the standard.
   - In its forced-colors rule, the sheet reads the token again, with the fallback `Canvas`.
   - The copy is an exception to "Tokens only" ([Components](../design-standard/components/README.md#rules-for-each-component), rule 1). It stays until the human decides the browser list (D20).

## 3. `data-skin` and how each layer applies

| What | Selector | File |
|---|---|---|
| Each `c` token | `:root` | `core.css` |
| The dark value of each `c` color | The 2 dark blocks of today: `@media (prefers-color-scheme: dark)` with `:root:not([data-theme='light'])`, and `:root[data-theme='dark']` | `core.css` |
| Each `s` color, the tile columns | `:root[data-skin='te']` | `skin-te.css` |
| The dark value of each `s` color | The same 2 dark blocks, with `[data-skin='te']` | `skin-te.css` |
| The 5 script tokens (`--s-script-*`) | `:root[data-skin='te']` and `:lang(te)` | `skin-te.css` |
| Forced colors, from bead OtherTongue-cdta.11 | `@media (forced-colors: active)`, the last block | Each of the 2 files |

Rules:

1. **Fixed text.** The `html` element of `index.html` has `data-skin="te"` as fixed text. No code sets the attribute while the app has one language.
2. **Light and dark apply as today:** `data-theme`, `prefers-color-scheme` and the `otTheme` copy of ADR-0002. Stage 0 does not change this mechanism.
3. **The script tokens have 2 selectors.** `:lang(te)` gives each Telugu text the Telugu values, also on a page of another language ([Layers](../design-standard/layers.md#how-each-layer-applies), rule 2). `:root[data-skin='te']` is also necessary. Reason: rules of today read the script font and the script size on elements with no `lang` (a text field and a key).
4. **The name is not `data-lang`.** The `lang` attribute is the language of a text, and a screen reader uses it. The skin attribute must not look like it.
5. **`data-festival` is in alpha.3.** The human decided on 2026-12-24 that the rest of the redesign is in alpha.3: "Have a pm agent move the rest of the cdta redesign into alpha.3". Before that decision, this rule said that `data-festival` is not in alpha.3. The [festival spec](../specs/festivals.md) gives the rules (sections 6 and 10), and bead OtherTongue-cdta.36 builds them:
   - The value of the attribute is the `skin` of a festival record.
   - The app sets the attribute on the root element for a page view that shows the festival of the day, and it removes the attribute for each other page view. No code sets it before the first paint of the app shell.
   - A culture note has the attribute on the box of its drawing, on each day of the year.

## 4. Name check

Bead OtherTongue-cdta.10 adds `scripts/check-token-names.mjs`, with `node --test` tests. It is a CI step, and `docs/building.md` names it.

The check reads these parts of `apps/web`: `src`, `e2e`, `public` and `index.html`. It finds a custom property in a declaration, in `var()`, in a Svelte `style:--x` directive, in `setProperty` and in `getPropertyValue`.

The check fails in these cases:

| Case | The check fails if |
|---|---|
| (a) | A `--c-`, `--s-` or `--f-` name is read, and no token file declares it |
| (b) | A token file declares a name of another owner, or a name that does not obey section 1, rule 1. This applies to each block of the file |
| (c) | A file outside `apps/web/src/tokens/` declares a token |
| (d) | Another custom property does not start with `--_`, and it is not in `scripts/token-names-old.txt` |
| (e) | A color token has no dark value, or the 2 dark blocks of a file differ |
| (f) | Bead OtherTongue-cdta.36 adds this case. A festival file sets a token where the page shows no festival skin, sets it for 2 skins in one rule, or sets it for forced colors. A festival skin does not set its 3 colors. A file of `apps/web/src` outside `apps/web/src/lib/festival/` reads an `--f-*` token |

Rules:

1. A test proves each failure.
2. `scripts/token-names-old.txt` is the list of the old private names. A name with no use must leave the list, so the list only gets shorter. A bead that restyles a component gives its private properties `--_` names.
3. The check stays the same when the files become generator output.
4. Bead OtherTongue-cdta.36 extends the check for the festival file (section 2.1, item 5): the file has the owner `f`, cases (b) and (e) apply to it, and case (f) is new. In that file, case (e) applies to each festival skin. Before that bead, no file declared an `--f-*` token, and case (a) failed for each read of one.
5. The check does not test the widths in `@media` rules (section 6).

Examples:

| Code | Result |
|---|---|
| `skin-te.css` declares `--c-color-focus` | Fails: case (b) |
| `core.css` declares `--c-colour-ok` or `--c-color-ok-fill-soft-2` | Fails: case (b). The group is not in the list, or the name has more than 4 parts |
| `lesson.css` declares `--s-color-accent` | Fails: case (c) |
| A component reads `var(--s-color-accent-hover)` | Fails: case (a). No token file declares that name |
| A component declares `--_panel: var(--s-color-surface)` | Passes |
| A component declares `--panel`, and the name is in the list of old names | Passes, until a bead restyles the component |

## 5. Pair check

1. **Bead OtherTongue-cdta.10 has no pair check.** Reason: section 2.2, rule 1. The axe test and `theme.spec.ts` stay.
2. **Bead OtherTongue-cdta.21 adds a Vitest test** in `packages/design-tokens`. It runs in the CI job `Web tests`. It needs no browser.
3. The test computes each pair of `pairs.json` from the hex values, for the Telugu skin and the 4 sample skins, in the 2 themes. Version 1 of the standard has 47 pairs ([Pairs](../design-standard/color/pairs.md#the-list)). The least ratio is 4.5 for text and 3 for a mark. The test does not round a ratio before it compares. The 4 recipe inputs of each sample skin are in `packages/design-tokens/test/sample-skins.json` ([Recipe](../design-standard/color/recipe.md#inputs-and-results-of-the-5-palettes)). That file is test data: the generator writes no style file from it.
4. The test also checks the [rules for the recipe inputs](../design-standard/color/recipe.md#rules-for-the-inputs).
5. **The recipe test compares with a fixture that is in git.** `packages/design-tokens/test/expected-palettes.json` holds each expected color of the 5 palettes, in the 2 themes. The test fails if the recipe gives a value that is not equal to the fixture.
   - Bead OtherTongue-cdta.21 copies the values one time from the chapter tables of the standard: [the Telugu palette](../design-standard/skins/telugu.md#palette) and [the 4 sample palettes](../design-standard/skins/outlines.md#palettes).
   - No generator, build step or test writes the fixture. The test has no update mode. Thus it does not use a Vitest snapshot.
   - Reason: a build generates the tables in `reference/` from the recipe (section 2.3, item 5). A comparison with those tables passes also when a constant of the recipe is wrong.
   - A new version of the recipe is a change of the standard ([Recipe](../design-standard/color/recipe.md#how-to-change-the-recipe)). The PR of that change edits the fixture, and its diff shows each changed expected value.
6. **A test proves that the pair check fails.** One case has a text pair below 4.5. One case has a mark pair below 3. The 2 cases use test colors, not a palette that ships. Bead OtherTongue-cdta.21 adds them.
7. **Bead OtherTongue-cdta.11 adds no second pair test.** After it runs the generator, the test of item 2 covers the colors that ship.

## 6. What alpha.3 builds, and what it leaves out

The order is OtherTongue-cdta.10, then OtherTongue-cdta.21, then OtherTongue-cdta.11.

| Part | Bead |
|---|---|
| The rename of the 22 names. The 2 token files, by hand. `data-skin`. The name check | OtherTongue-cdta.10 |
| `packages/design-tokens` (token data, pair list, recipe, generator, pair test, the 2 test data files of section 5). `skin.json`. The generated tables in `docs/design-standard/reference/`, with a drift check. The CI rule below. This bead changes no file of `apps/web` | OtherTongue-cdta.21 |
| The generator output in the 2 token files. The 2 forced-colors blocks. The copies of the page color (`public/theme.js`, `index.html`, the manifest colors in `vite.config.ts`) | OtherTongue-cdta.11 |
| The festival token file, `data-festival`, the file contract for drawings and the name check for the festival file. The [festival spec](../specs/festivals.md) decides them (sections 6 and 10). This part is in alpha.3 after the human decision of 2026-12-24 (section 3, rule 5) | OtherTongue-cdta.36 |

**CI rule for the generated tables.** `scripts/ci-changes.mjs` gives no CI job to a PR that changes only `.md` files in `docs/`. Thus a PR that changes only a generated table does not run the drift check. Bead OtherTongue-cdta.21 adds a rule: a change in `docs/design-standard/reference/` runs the job that has the drift check. It also adds a case to `scripts/ci-changes.test.mjs`, and `docs/building.md` names the rule.

Alpha.3 leaves out these parts. Until 2026-12-24 the festival files were in this table. The 2 questions of that row have these answers in the festival spec (section 10): the file `festival-<lang>.css` declares the `--f-*` tokens, and they need no value while no festival is active.

| Part | Bead |
|---|---|
| The check of `@media` widths. The app has old widths until beads OtherTongue-cdta.12 and OtherTongue-cdta.15 merge | No bead yet |
| Skin data that is not a token (helpers, script place, keyboard kind). The skin at the first paint with 2 languages. These are the open decisions A3 and A4 of the standard | No bead yet |
| `--_` names for the old private names | Each bead that restyles the component |
| The focus ring in `--c-color-focus` (section 2.2, rule 5). The scrim in `--c-color-scrim`, with its opacity for forced colors and its fallback value (section 2.4, items 6 and 7) | Each bead that restyles the component |

Rows 1 to 3 have no build bead. The human decides if each part gets a bead, and when. No agent builds these parts before that decision.

The architect also cut 2 parts of the first layout proposal: a file `recipe.json`, and a separate folder for generated style files. [Layers](../design-standard/layers.md#for-stage-0) names that folder (`apps/web/src/generated/tokens.css`), and that text gets a correction (see "Consequences").

## 7. Where this text differs from the decision record

The human accepted revision 2 of the record. The record did not change after that. This text differs from it in these points. The human decides on each one in the review of this ADR. Rows 6 to 13 come from review panel run 1 of PR 491. Row 14 comes from run 2.

| Record | This ADR | Reason |
|---|---|---|
| Rule 5: the test computes "the 43 pairs" | Each pair of `pairs.json`: 47 pairs in version 1 (section 5, item 3) | The standard got pairs 44 to 47 after the record was written |
| Rule 2: the core data gives "the system color of each color token" | The forced-colors value of each token that has one. 30 of the 36 color tokens get a system color. The 3 shadow colors and the 3 festival colors get no value. The 2 elevation tokens get the keyword `none` (section 2.4, item 1) | The standard gives no system color to the 3 shadow colors and the 3 festival colors. It gives `none` to the 2 elevation tokens |
| Rule 2: a new shadow color is "transparent" in stage 0 | Transparent, written as `#00000000` (section 2.2) | The same rule says that colors are hex only |
| Rule 2 has no rule for the selector of a forced-colors block | The selector must win against each theme block of its file (section 2.4, item 4) | Without it, a dark block that is more specific replaces the system color |
| Options not chosen: "a mechanical diff of 400 uses" | About 350 uses, in 6 style files, 25 components and 3 TypeScript files | A count of the 22 names in `apps/web/src` on 2026-12-23 |
| Rule 2: the core data gives "the system color of each color token" | For `--c-color-scrim`, the token value is `Canvas`, and the sheet component sets the opacity of 70% (section 2.4, item 6) | The value of the standard, "Canvas, at 70% opacity", is not one system color. The files permit no `color-mix()` |
| Rule 5: the test checks "that the recipe gives the palette tables of the standard again" | The test compares the recipe with a fixture in git that no generator writes (section 5, item 5) | A build generates the tables from the recipe. A comparison with them passes also when a constant is wrong |
| Rule 5 names no test that proves a failure of the pair check | Bead OtherTongue-cdta.21 adds 2 cases: a text pair and a mark pair (section 5, item 6) | No bead had this test for the pair check that ships |
| Rule 2 names no file for the inputs of the 4 sample skins | `packages/design-tokens/test/sample-skins.json`, as test data (section 5, item 3) | The pair test needs the inputs, and the app ships no sample skin |
| Rule 2: bead OtherTongue-cdta.10 "selects the role of each use" of `--accent` | Each focus ring stays on `--s-color-accent` in stage 0 (section 2.2, rule 5) | The value of `--c-color-focus` is not the value of `--accent`. The learner must see no change |
| Skeptic section, cut 1: a stage 1 page that merges before bead OtherTongue-cdta.11 "keeps the colors of today" | Exception: a rule that reads `--c-color-focus` or `--c-color-scrim` shows the color of the standard (section 2.2, rule 6) | The 2 tokens are new core tokens. Rule 2 of the record gives them the value of the standard |
| Rule 1: the pattern has 3 fields, and a name has "at most 4 parts after the letter" | The variant has 1 part or 2 parts (section 1, rule 1) | Without this, the pattern and the limit do not agree |
| The table: the row of bead OtherTongue-cdta.21 names no CI rule | The bead adds a rule to `scripts/ci-changes.mjs` (section 6) | A PR that changes only a generated table runs no CI job today |
| No rule names a fallback value for a `var()` that reads a token | Each `var()` that reads `--c-color-scrim` in a `::backdrop` rule has a fallback value, until D20 is answered (section 2.4, item 7) | In an older browser, `::backdrop` does not inherit a custom property, and the scrim is then transparent |

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| **One owner for each token, in its name; 2 token files; a name check (chosen)** | A script finds a wrong override from the name. A reviewer sees a wrong use in the name. Static files: correct first paint, offline, no script | A change of owner is a rename of each use. The dark values are 2 times in each file |
| One name for each token, and the layers override it in order (`@layer` or file order) | Short names. A festival can change any color | A wrong override gives no error, and a script cannot find it from the name. `@layer` needs a browser list (D20) |
| Core writes the forced-colors value of each `s` token (the words of the standard) | One block for all forced colors | It is an exception in case (b) of the name check. Core must then know the selectors of each skin |
| The token data and the generator in bead OtherTongue-cdta.10 | One step. No values by hand | The rename blocks each other web bead of the redesign. Recipe logic in a mechanical diff of about 350 uses is hard to review |
| The W3C token format with a build tool | A standard format | A new dependency. No design tool reads the data |
| The app sets the token values at run time from the skin data | No generated file | The first paint has wrong colors. A PR does not show a changed value. More work on a low-end phone |

## Consequences

- **Good:**
  - A wrong override is a CI failure, not a color that is wrong on one page.
  - Stage 0 is a mechanical rename. The learner sees no change, and the screenshots before and after are equal.
  - The token files are static. The first paint is correct, also offline, and the app runs no token code.
  - The generated files are in git. A reviewer and the human see each changed value in the PR.
  - A new language adds one skin file and one `skin.json`. It changes no component.
- **Bad:**
  - A rename has no alias. A branch that is open during the rename gets conflicts, so bead OtherTongue-cdta.10 runs with no other `apps/web` bead beside it.
  - A token name that changes in the review of the standard after bead OtherTongue-cdta.10 merges costs a second rename.
  - From bead OtherTongue-cdta.10 to bead OtherTongue-cdta.11, the 2 files are written by hand, and 16 skin colors have temporary values.
  - Each file has its dark values 2 times, and from bead OtherTongue-cdta.11 its own forced-colors block. Case (e) and the generator keep them correct.
  - A change of a core color can change each skin palette. Reason: the recipe tests the edge color and the accent text against core fills ([Recipe](../design-standard/color/recipe.md), steps 13 and 15).
  - Until each component is restyled, the app has 3 ring colors: `--s-color-accent` on an old component, the private `--focus` on the old keyboard, and `--c-color-focus` on a restyled component.
  - The 2 files add about 140 declarations to the initial CSS, and each color token is there 3 times. From bead OtherTongue-cdta.11, a color token with a forced-colors value is there 4 times. The CSS budget of 20 KiB (gzip) applies.
- **Follow-up:**
  - Bead OtherTongue-cdta.3 corrects the standard: [Layers](../design-standard/layers.md) (rule 3, the row "Theme: forced colors", the row "Language skin: script type", and the paths in "For stage 0") and [Color](../design-standard/color/README.md#forced-colors) (rule 1). The new words: core decides the forced-colors value, the file of the owner holds it, and a skin has no input.
  - Bead OtherTongue-cdta.3 also corrects the scrim in 3 places (section 2.4, item 6). The places are the row `--c-color-scrim` of [the token table](../design-standard/color/README.md#color-tokens), rule 7 of [Forced colors](../design-standard/color/README.md#forced-colors), and rule 5 of [Sheet and side panel](../design-standard/components/feedback.md#sheet-and-side-panel). The new words: the token is `Canvas`, and the sheet sets the opacity of its scrim layer. The sheet chapter also gets the fallback value of section 2.4, item 7.
  - Bead OtherTongue-cdta.4 wrote the [festival spec](../specs/festivals.md). It decides the points of the festival skin that section 6 left open before 2026-12-24. Bead OtherTongue-cdta.36 builds them.
  - No bead exists yet for the check of `@media` widths and for the skin data that is not a token. The human decides if each part gets a bead (section 6).

## Revisit when

- A second language gets a skin. Then decide where its skin file loads and how the app sets `data-skin` before the first paint (A3 and A4 of the standard).
- The human decides the browser list (D20). Then `light-dark()` can remove the second dark block, and case (e) of the name check changes. Then also decide if the fallback value of the scrim stays (section 2.4, item 7).
- The standard lets a festival change a `c` color or an `s` color (section 1, rule 8).
- A design tool must read the token data. Then look at the W3C token format again.
