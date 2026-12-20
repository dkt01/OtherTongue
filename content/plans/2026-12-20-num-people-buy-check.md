# Check of the unit 7 lessons for counting people and buying things

**Date:** 2026-12-20. **Bead:** OtherTongue-6l7.232 (split from OtherTongue-6l7.110). **Checker:** `linguist` agent.

This file records the check of the entries that three unit 7 lessons use (NUM-23 to 26, 29 to 31 and the dialogue). It is not a review batch. No entry is `native-verified`, so the app shows these lessons as draft lessons in an alpha pack. The agent did not create the numbers batch (bead OtherTongue-6l7.93).

## Lessons

| Lesson | New items | Examples |
|---|---|---|
| `te-lesson-numbers-people-2-4` (Counting two to four people) | `te-iddaru`, `te-mugguru`, `te-naluguru` | two came, three came, four came |
| `te-lesson-numbers-people-5-how-many` (Five people and how many) | `te-aiduguru`, `te-enni`, `te-enta` | five came, how many people came, how many flowers |
| `te-lesson-numbers-buy-things` (Buying two or three things) | `te-okati-short` (ఒక, NUM-29) | the 5 lines of the dialogue |

The dialogue has 5 lines, in this order: (1) buyer: ఒక పువ్వు ఎంత? (2) seller: ఒక పువ్వు పది రూపాయలు. (3) seller: మీకు ఎన్ని కావాలి? (4) buyer: నాకు రెండు కావాలి. (5) buyer: సరే, మూడు ఇవ్వండి. Each line is an example record (`te-ex-buy-*`). The buyer asks the price of one flower. The seller gives it and asks how many. The buyer asks for two and then, after "OK", for three.

## Method

The earlier [check of NUM-01 to NUM-31](2026-12-19-num-check.md) covered the 7 entries that the lessons teach. This bead did not change them. The 11 new examples are `agent-checked`. The sentences are agent-written. Their source is the [Wikibooks page on Telugu numbers](https://en.wikibooks.org/wiki/Telugu/Numbers) for the number words only (read on 2026-12-19, as in its source record). It lists iddaru, mugguru, naluguru and aiduguru under "Numbers referring to people" and says that the rest are made with the suffix -guru. It has no sentence. The agent did not find a page that gives a whole sentence.

## Points for the native speaker

Not asked in a batch yet. Each point has a question ID on the record that holds it.

| Question ID | Record | Point |
|---|---|---|
| `pending-num-people-examples` | `te-ex-num-two-came`, `-three-came`, `-four-came`, `-five-came` and `te-ex-num-how-many-flowers` | Are "X came" in the plural-respect form వచ్చారు and "How many flowers?" natural? Is వచ్చారు right for a group of 2 to 5 people? |
| `pending-num-entamandi` | `te-ex-num-how-many-people` | ఎంతమంది is agent knowledge. Is it the usual way to ask "how many people"? Is the one-word spelling right, or do people write ఎంత మంది with a space? The seed list has only ఎన్ని. The lesson does not state that ఎన్ని is for things, because it has no note step. The question stays open: the speaker should confirm that ఎన్ని is not used for people. |
| `pending-num-buy-dialogue` | The 5 dialogue lines | Is the dialogue natural at a stall? Would a seller say "ఒక పువ్వు పది రూపాయలు" or "పువ్వు పది రూపాయలు"? Is "నాకు రెండు కావాలి" or "రెండు కావాలి" shorter and more usual? Is "సరే, మూడు ఇవ్వండి" polite enough? |
| `pending-num-rupayalu` | `te-ex-buy-ten-rupees` | రూపాయలు has no lexeme yet. Do people say రూపాయలు or రూపాయి, and is "padi" or "padhi" the usual typed form? (The row "padi" or "padhi" is in batch 3, B3-01.) |
| `pending-other-before-noun`, `pending-num-1-count` | `te-okati` | Already open. The lesson Buying two or three things teaches ఒక as a form of `te-okati`. |

Points that are already open and not asked again: `pending-num-15-spoken`, `pending-num-14-18-spelling`, `pending-num-19-spelling` (see [the numbers 13 to 20 check](2026-12-20-num-13-20-check.md)).

## Gaps for later (not a problem for the alpha)

- The lessons teach people 2 to 5. The page says that the rest add -guru. No entries exist for ఆరుగురు and higher. The speaker has not said whether the pattern holds for every number (for example ఒకరు for one person).
- No entry exists for రూపాయి, for పది as a form of `te-padhi` with its own lesson, or for ఎంతమంది. A later bead can add them.
- `te-idi-entha` (ఇది ఎంత, "how much is this") is not in these lessons. The shopping module (bead OtherTongue-6l7.115) can teach it.
- `te-puvvu` (flower) is still `draft`. The dialogue and the flower example use it. It needs a check before a strict pack.
