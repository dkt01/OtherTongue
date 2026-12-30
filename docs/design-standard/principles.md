# 1. Principles

Each screen, each component and each later design bead obeys these principles. If a rule in a later chapter conflicts with a principle, the principle is correct, and the rule is a defect.

## The 8 principles

1. **For adults.** The app is friendly and warm. It is not childish. It has no mascot, no character and no animal.
2. **The language comes first.** Each main screen shows words of the language, not numbers about the learner. The home page teaches before a lesson starts: each tile shows a word.
3. **One task on each screen.** A lesson step shows one task. The buttons are in the same place on each step.
4. **Nothing is locked.** Each lesson is open. The app marks one lesson as "Next". It does not force an order.
5. **Helpers that the learner can hide.** Romanization, English and sound help the learner. The learner can hide each helper, and the choice applies on each screen.
6. **No pressure.** See [The "no pressure" rule](#the-no-pressure-rule).
7. **No text on a decoration.** A drawing never carries meaning alone, and text is never on a festival color. The one declared case is in [Festivals](festivals.md#the-declared-case).
8. **Color, motion and shape never carry meaning alone.** Each state also has words, an icon or a state for a screen reader.

## The "no pressure" rule

The app never makes the learner feel a loss or a debt.

| The app never shows | Reason |
| --- | --- |
| A message about missed days, a countdown or a loss message | These blame the learner |
| Points, hearts, gems, leagues or levels | These reward the count, not the language |
| A score, a pass mark or a timer in a lesson | A result is "Right" or "Not quite". It is not a grade |
| A locked lesson | Principle 4 |
| A motivation element with a zero or an empty ring for a new learner | A zero looks like a debt. A day count or a goal shows only when it is 1 or more. A fact of the path ("0 of 3 done") is not a motivation element |
| A reminder or a notification | The app sends none |
| A level, a duration or a percentage of the language | The app claims only what it measures. Each number is a count of events |
| A sound effect | A result has words and an icon |
| A shake, a flash or a red screen for a wrong answer | A right answer and a wrong answer get the same respect |

More rules:

1. A count never goes down because the learner did not practice. The one exception is the streak ([Exceptions by the human](#exceptions-by-the-human)).
2. Each motivation element says what the learner did. It does not say what the learner did not do.
3. A commercial tone is not permitted: no offer, no count of days, no "do not miss". This rule is about a text that sells or urges, for example "3 days left". The days practiced and the streak are counts of what the learner did, and [Motivation](patterns/motivation.md) governs them.
4. An Easter egg gives no points, no progress and no count ([Easter eggs](patterns/easter-eggs.md)).

The motivation elements and their data are in [Motivation](patterns/motivation.md).

### Exceptions by the human

The rule has 2 exceptions. The human decided each one on 2026-12-25, and each answer differs from the proposal of the designer. The rule has no other exception. Only the human can add an exception ([Change the standard](changing-the-standard.md#kinds-of-change)).

| Exception | Answer of the human | The limits that stay |
| --- | --- | --- |
| **The streak:** a count of days in a row | "Add a streak" ([D3](changing-the-standard.md#answered-decisions)) | The streak is the one count that goes down because the learner did not practice. A change of time zone can also end a streak, although the learner practiced on each day ([Motivation](patterns/motivation.md#stage-2), rule 7). No element shows that a streak ended. Thus the app has no text about the end, no count of the streak that ended and no motion of a fall. It has no break sign, no change of color and no sound for the end. No accessible name and no announcement for a screen reader says it. After a missed day, the next practice shows only the new count, 1, with the same respect as a rise. The human decided that only the new count shows, with no old count and no fall: "Yes, only 1 comes in (Recommended)". An old number shows only in the motion of a rise, where the human decided it on 2026-12-26: "Yes, old then new". It is the count of the day before in the same streak, and never the count of a streak that ended. After a change of time zone, the new count can be more than 1, and the app shows only that count. No text names the missed days. The app gives no warning before a day ends, no countdown and no reminder. The streak shows no zero. The learner can turn it off |
| **The text "Welcome back."** at the first lesson end after 7 or more missed days | "Keep it" ([D23](changing-the-standard.md#answered-decisions)) | It is the one text that depends on missed days. It does not name the missed days or their count. It does not say what the learner did not do |

1. Each exception is narrow. The streak is an exception to rule 1 of "More rules" only. The text "Welcome back." depends on missed days. Thus it is an exception to one row only: "A message about missed days, a countdown or a loss message". It is not a countdown and not a loss message. Each other row of the table above and each other rule of "More rules" applies to the 2 exceptions.
2. An exception does not permit a new element. A design bead cannot use the streak as a reason for a second count that goes down. It cannot use "Welcome back." as a reason for a second text that depends on missed days.
3. The designer and the `accessibility` agent advised against the streak. The number is smaller after a missed day, and the learner can feel that as a loss. Thus each limit of the third column is a rule, and the `accessibility` agent reviews the design of the streak.
4. The human selected the design of the streak on 2026-12-26: option A, "In the day chip", of bead OtherTongue-cdta.74.3 ([L8](changing-the-standard.md#answered-decisions)). The streak is the second fact of the day count, and it has no element of its own. The look of the 2 exceptions is in [Day count and daily goal](components/learning.md#day-count-and-daily-goal). Their data and their rules are in [Motivation](patterns/motivation.md#the-streak).

The mockups of option B obey each row of the table. They draw no streak. The notes of the mockups have the text "Welcome back.". No drawing of the lesson end of those mockups shows that text. The mockups of bead OtherTongue-cdta.74.3 draw the streak, and the lesson end with "Welcome back." (screen 7).

## Own identity

The identity comes from the script of the language and from an everyday craft of its speakers. For Telugu, the parts are word tiles, the letter అ and a marigold.

1. Do not copy the trade dress of another product.
2. The main color is never the green of "right". The main hue is 25 degrees or more from that green (hue 150), and the band from 65 to 125 degrees is not used ([Color](color/README.md#rules-for-the-colors-of-a-skin)). That green shows only for a right answer.
3. Each stop of the path is a word tile: a card with a word, its helper lines and the lesson title. It is not a round icon button.
4. "Back" is in the action bar, left of the main button.

The comparison of the mockups with other products is done. The report is in the notes of bead OtherTongue-cdta.9, and the human accepted it on 2026-12-23: [D22](changing-the-standard.md#answered-decisions).

## How to use the principles in a review

For each new screen, answer these questions. Each answer must be "yes".

1. Does the screen show the language before it shows a number?
2. Can the learner do the task with each helper off?
3. Does no count other than the streak go down after missed days, and does no motivation element show a zero?
4. Does each state have words or an icon in addition to its color?
5. Is each control in the same place with the festival skin on and off, when the festival notice is closed?
6. Is the screen correct with reduced motion, with forced colors and at 200% text?
