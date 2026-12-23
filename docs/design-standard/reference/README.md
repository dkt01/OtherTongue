# Token reference

<!-- Generated file. Do not edit it. Run `npm run tokens:generate` (docs/building.md, "Design token data"). -->

A build generates each file of this folder from the token data. The token data is the source of each value of the [design standard](../README.md). A file here shows the data. It is not a proof of the recipe: the recipe test compares the recipe with expected values that no build writes ([ADR-0021](../../adr/0021-design-token-architecture.md), section 5).

| File | Content | Source |
| --- | --- | --- |
| [tokens.md](tokens.md) | Each token: owner, value, forced-colors value, use | `packages/design-tokens/tokens/tokens.json` |
| [pairs.md](pairs.md) | The pair list | `packages/design-tokens/tokens/pairs.json` |
| [skin-te.md](skin-te.md) | The skin `te`: the inputs, each color, the script values, the ratio of each pair | `packages/lang-te/skin/skin.json`, the recipe |

## How to change a value

1. Do not edit a file of this folder.
2. Change the source file. A change of a value is a change of the standard ([Change the standard](../changing-the-standard.md)).
3. Run `npm run tokens:generate`. Commit the source file and the generated files together.
4. CI fails if a file of this folder is not equal to a new run of the generator ([building.md](../../building.md#design-token-data)).
