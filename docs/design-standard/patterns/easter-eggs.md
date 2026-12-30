# 8. Patterns: Easter eggs

An Easter egg is a small thing that the learner can find by accident. It shows the language or the culture with respect.

**No Easter egg is decided.** The mockups draw 2 ideas and name 3 more. **Open: the human decides which ideas the app gets ([D8](../changing-the-standard.md#open-decisions)).** The rules below apply to each idea, now and later.

## Rules

1. **It is optional.** It is never in the way of a task, and it never holds back a button.
2. **The learner loses nothing if they never find it.** It gives no points, no progress and no count. The app never says "you found 2 of 5".
3. It has no sound. With reduced motion, its result shows with no move.
4. **It is a real `button` with a name**, so a keyboard and a screen reader can use it. It makes no trap, and it never moves the focus.
5. A result that has text is in a polite status line (`role="status"`). It speaks only after a press. An egg never uses an assertive live region.
6. **It never replaces content.** A word that the learner must read stays text. An egg never makes lesson content a control.
7. The button of an egg comes after the content that it belongs to, and its result comes after the button in the DOM order.
8. It works offline. It needs no network and no new server data.
9. It is for adults, and it shows a craft, a custom of the home or the language. No mascot, no joke about a person and no religious image.
10. It is not a copy of an Easter egg of another product.
11. **Language text.** An idea that shows text of the language can ship only after a native speaker has verified that text (hard rule 7 of `docs/factory.md`).
12. A festival decoration is not an Easter egg. It has its own rules ([Festivals](../festivals.md)).

## The ideas of the Telugu skin

Each idea belongs to the Telugu skin, because it uses the flower, the script or the content of Telugu. The Telugu text in the mockups is from `content/te`, and it is a draft: no native speaker has verified it.

| Idea | Trigger | What occurs | Data | Telugu text to verify | Drawn |
| --- | --- | --- | --- | --- | --- |
| Count with the marigold | A press on the lesson-end drawing | The flower turns a little, and a line below it shows the next number word, from ఒకటి (okati, one) to పది (padhi, ten). Then it starts again | The 10 number words of `content/te` | Yes: the 10 number words and their romanization | Yes |
| Letter blocks | A press on the quiet button "Letter blocks", the last control of a word card | A line after the button shows the word in its letter blocks, for example న · మ · స్కా · రం. The blocks jump one after the other. The word of the card stays plain text | The split of each word into letter blocks: a rule, or data of the content pack | Yes: the split of each word. A wrong split teaches a wrong reading | Yes |
| Telugu digits | A press on the day chip, after the learner has done the lesson on Telugu digits | The number of the chip shows in Telugu digits, for example ౧౨ for 12. The next press brings the usual digits back. The name for a screen reader does not change | The digit lessons, and `everCompleted` for them | Yes: the digits | No. It needs the day chip of stage 2 |
| The stamp has a date | A press on the stamp of a unit that is done | A line shows the day on which the learner completed the unit | The time of the first `lesson.completed` event of each lesson of the unit. The line shows the latest of these, as a local day | No | No |
| One more ring of petals | None. It comes at each 10th lesson end | The flower opens with one more ring of petals. No text, no count and no message say why | The count of `lesson.completed` events | No | No |

Notes:

- "Letter blocks" adds one stop on each word card for a keyboard user and a screen reader user. The `accessibility` agent checked the control in the mockups.
- The 2 ideas with no Telugu text do not need the native speaker.
- The motion of the 2 drawn ideas is in [Motion](../motion.md#named-motions).

## A new idea

A design bead that proposes an Easter egg gives these facts: the trigger, what occurs, the data, the text of the language that a native speaker must verify, and the result with reduced motion. A language skin can have its own ideas. Core has none.
