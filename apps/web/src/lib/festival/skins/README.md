# Festival skins: the drawing files

This folder holds the drawings of each festival skin that the app ships ([the festival spec](../../../../../../docs/specs/festivals.md), section 10). It has no drawing file yet. A festival skin ships only after a native speaker confirms its drawings and its colors ([the design standard](../../../../../../docs/design-standard/festivals.md#data), "Data", rule 7).

## One file for each skin

The path is `<language>/<skin>.svg`, for example `te/sankranti.svg`. `<skin>` is the `skin` of a festival record in `content/<language>/festivals/`. The build makes the skin list of the app from these paths (`../skins.ts`). Each file is a lazy chunk of its own, and the service worker precaches it.

A file is one `svg` element with 3 `symbol` elements. The `id` of a symbol is the name of its slot ([Motifs](../../../../../../docs/design-standard/motifs.md#slots)):

| `id`    | `viewBox`       | Slot                                                      |
| ------- | --------------- | --------------------------------------------------------- |
| `card`  | `0 0 120 120`   | The next-lesson card of Learn and of Script               |
| `badge` | `-10 -10 20 20` | The logo tile                                             |
| `tile`  | `0 0 72 72`     | The festival notice, and the culture note of the festival |

Rules:

1. Copy each symbol from the selected design file without changing any path ([the drawings](../../../../../../design/OtherTongue-cdta.34/README.md#for-the-build-and-for-the-content)).
2. A shape has only the classes `f1`, `f2`, `f3` (fills), `l1`, `l2`, `l3` (lines) and `glow`. `../drawing.css` gives each class its color.
3. A shape of the `card` symbol has no class. The slot gives its one color.
4. A file has no `style` attribute, no `style` element, no color value, no text, no digit and no script. The content security policy of the app forbids an inline style.
5. The 3 colors of the skin are in `apps/web/src/tokens/festival-<language>.css`.
6. One file is 4 KiB or less with gzip (`scripts/check-bundle-size.mjs`).

`skins.test.ts` checks these rules, and that each skin has a festival record. A skin with no record is an error.

## Test skins

`../test-skins/` holds the skins of the end-to-end tests. Only the `--mode e2e` build has them. Their colors are in `apps/web/src/tokens/festival-<language>.e2e.css`. No festival record has such a skin. `scripts/check-bundle-size.mjs` proves that a release build does not hold one.
