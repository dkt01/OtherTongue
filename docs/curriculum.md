# Curriculum outline

Status: draft by the linguist agent, 2026-12-06. It was revised after panel run 1 and after the human's answers of 2026-12-06. Unit 1 is split into two units. The lessons are recounted, so that a lesson with reviews fits in 15 minutes. The romanization display rule is added. Bead: OtherTongue-i3w.29. Not approved. The speaker and the human review it later (OtherTongue-i3w.31 to i3w.33, gate G1). Nothing here is `native-verified`.

Part 1 (sections 1 to 9) has the Core track. Part 2 (sections 10 to 17) has the Applied, Advanced and Digital-writing tracks (bead OtherTongue-i3w.30). Part 2 starts after the Core open questions.

## 1. Inputs and decisions

| Input | What it gives |
|---|---|
| [pedagogy.md](pedagogy.md) sections 8 and 9 | The 16 design principles. This outline cites them as P1 to P16 (the numbered list in section 9). |
| Human decision, 2026-12-06 (pedagogy.md section 8, item 2) | Hybrid path. Speech comes first. Script and reading are part of the main path. The script also has its own separate path. This is a rule for this outline, not a question. |
| Human decision, 2026-12-06 (pedagogy.md section 10, item 2) | Content under CC BY-NC is reference only. Do not copy or adapt it. All lesson text here is original. |
| [specs/keyboard.md](specs/keyboard.md) sections 6.4 and 13 (Q2) | Q2: "Digital-writing typing quizzes: script only. Early Core recall quizzes: romanized allowed." Section 6.4 says each quiz type sets `allowRomanized`. The spec does not say where "early" ends. |
| [specs/keyboard.md](specs/keyboard.md) section 13 (Q-N1, Q-N4, Q-N6) | Q-N1: the rare letters ఌ ౡ ౘ ౙ ౚ ఀ do not go on the keys, and ఱ is not taught. Q-N4: the speaker sees ఁ only in old books. Q-N6 (the sign ృ) is still open. |
| [specs/romanization.md](specs/romanization.md) | ISO 15919 is the canonical stored romanization. Casual spellings are accepted variants. Human decision 2026-12-06 (H8): the casual form is the main display form, not ISO. ణ is `ṇ`. ఋ is `r̥` (rare, Sanskrit words). Section 2.3, note 2: ఱ is not taught. |
| [plan.md](plan.md) Phase 1 and Phase 3 | The Core track is shared by all learners: sounds, script and basic grammar. Gate G3 asks about 5 alpha users to finish it. |
| [../content/plans/core-entry-list.md](../content/plans/core-entry-list.md) | The 255 candidate entries in 8 topics. Units use them by row code (NUM, FAM, BOD, FOO, GRT, PHR, VRB, WRD). The codes refer to the list as it is on main on 2026-12-06. Lessons use content IDs later, when the corpus beads add the entries. |

## 2. Assumptions

Every assumption is open until the speaker or the human answers. Each unit marks the assumptions it depends on, for example `[A3]`.

| ID | Assumption | Who decides |
|---|---|---|
| A1 | The learner knows English and no Telugu. The learner has a phone and can play audio. | Human |
| A2 | One unit is a group of lessons. The Core track has 17 units and 132 lessons (the count for each unit is in section 6). The lesson count is an estimate that comes from the rule in A15 (3 new items for each lesson with reviews). At 5 lessons each week this is about 26 weeks (about 6 months). At 3 lessons each week it is about 44 weeks. The lesson length and the count are design guesses (P9). Gate G3 needs about 5 alpha users to finish the Core track, so the track length sets the G3 date. Units 1 to 9 are 81 lessons: about 16 weeks at 5 lessons each week, about 27 weeks at 3 lessons each week. Units 1 to 9 are the first slice (the same content as "units 1 to 8" before unit 1 was split into two units). Human decision, 2026-12-06 (H1): keep the units and define this first slice. The G3 scope is still decided at G1. Do not tell learners a duration (P14). | Human |
| A3 | The order of the letters follows the words of each unit (the letter budget in section 3). It is not the standard chart order and it is not a claim about the best teaching order. The chart order (velar, palatal, retroflex, dental, labial) goes into the script reference. The speaker has not confirmed what order learners know (keyboard.md Q-N3 is open). We did not measure letter frequency. The word-list bead tests a frequency order (న ర ల మ వ య first). Our proposal: aspirates are common in Sanskrit-derived everyday words (for example ధన్యవాదాలు, బంధువులు, భోజనం), so they come where such words are used. | Speaker, human |
| A4 | A unit teaches only the letters that appear in the words of that unit. Words read in script use only the letters taught so far. The cap is 8 new consonants for each unit. Vowel letters and signs are counted separately. A letter may come first in a drill and then in a word. The letter budget and the reading plan in section 3 are proposals. A later linguist bead checks them against the final word lists and may move letters between units. | Linguist, later bead |
| A5 | Rare letters. ఌ ౡ ౘ ౙ ౚ ఀ and ఱ are not taught (keyboard.md Q-N1). ఋ and ౠ are Sanskrit-only. We propose recognition only for ఋ and for the sign ృ (it appears in words such as కృష్ణ). The speaker has not answered for ఋ ౠ ృ (Q-N6 is open). ణ is a common letter. It is taught as a letter drill in unit 9, because no core-list word uses it. ఘ ఝ ఠ ఢ ఙ ఞ occur in no core-list word. We propose recognition only for them. | Speaker |
| A6 | Telugu digits ౦ to ౯ are taught as recognition only, in the numbers units. Real use mixes Telugu and Western digits. We have not checked which is common in signs, films and phones. keyboard.md Q16 says ASCII and Telugu digits compare as equal in answers, unless a quiz sets `requireTeluguDigits`. | Speaker |
| A7 | The first lessons use the spoken register of Krishna District (the speaker's speech). Where speech in Telangana or other regions differs, a short note says so. We have no source for most regional differences. | Speaker |
| A8 | Script input in units 10 to 17, and the romanization that learners see. Human decisions, 2026-12-06 (H2, H6, H8). (1) Recall quizzes accept casual romanized answers for the whole Core track. Script is tested by recognition, matching and order, not by typing. The typing preview stays optional (unit 13). (2) Design A (bead OtherTongue-mny, closed): the app accepts any listed romanization. The pool is the lexemes in the current quiz session (human decision, 2026-12-06, bead OtherTongue-4nt). See [romanization.md](specs/romanization.md) section 4.1. (3) The main form that learners see is the casual messaging romanization. It is not ISO 15919 with bars over the long vowels. ISO 15919 stays the stored canonical form and is not the default display. When the learner types another listed form, the app shows the other forms. The spec changes are in bead OtherTongue-aev: [specs/romanization.md](specs/romanization.md) section 4.5 and [specs/keyboard.md](specs/keyboard.md) section 6.4. In this outline, "romanization" shown to learners means the casual form. | Human |
| A9 | Audio comes first in every unit. Synthetic speech (the TTS option chosen at gate G0) is the default source of audio (plan.md). The speaker listens to the audio and checks it. Rough estimate, a guess with no source: about 60 letter items, 255 list rows and about 150 dialogue lines make about 450 audio items. Listen and check takes about 0.5 to 1 minute for each item, so about 4 to 8 hours. Checking the text (spelling, register, meaning) is a separate job, about 2 to 4 hours for the same items. If the human decides that the speaker records, the time is longer. | Human, speaker |
| A10 | The script path is open to every learner. A learner can take it with no speech lessons, and the reverse. This follows the human decision on the hybrid path. The app does not block either. | Decided (rule) |
| A11 | The order of the units for speech follows need (greet, introduce, ask, buy, eat), not grammar rules (P1, P11, P13). | Human |
| A12 | Grammar is shown after the learner has met three to five examples (P4, a design guess). In the Core track it stays short. Depth goes to the Advanced track. | Human |
| A13 | Tracing a letter with a finger is an addition to the plan. It is not in plan.md. Every tracing item has a non-gesture alternative (matching or order), so learners who cannot trace can finish the unit. | Human, accessibility reviewer |
| A14 | Telugu words in this outline come from the core entry list and the seed. The linguist did not check them with a speaker. Every unit waits for the speaker before it is final. | Speaker |
| A15 | We expect each lesson to take at most 15 minutes, and due reviews (P8) count inside the 15 minutes (human requirement and answer to H9, 2026-12-06): a learner should never need to commit more than about 15 minutes to finish one lesson and its reviews. A unit is a group of lessons, and each unit states its lesson count. A new item is a word, phrase or letter that the learner hears or sees for the first time in that unit. Reading in script a word the learner already met in speech is reading practice, not a new item. **Rule.** A lesson that also has due reviews carries at most 3 new items (an estimate, untimed, between 2 and 3 in a normal lesson). Only the first lesson of the track has no reviews, so it may carry up to 5 new items. We count the new items of a unit and divide by 3, rounded up, to get the lesson count. Where an earlier count was higher, we kept it for drill lessons (units 13 to 15). All figures are estimates. We did not time any lesson. The alpha test checks the real time, and the counts change if lessons are too long or too short. | Human |

## 3. Shape of the Core track

The Core track has 17 units in 4 stages. Each unit has two strands:

- **Speech strand.** Audio dialogue, key sentences and vocabulary from the core list. This strand is the main path (P1, P11).
- **Script strand.** Letters, signs and reading practice. The words of the speech strand give the reading practice (P6).

A learner on the main path does both strands in order. A learner on the script path follows the script strands only, with the same words (section 4).

| Stage | Units | Goal of the stage |
|---|---|---|
| A. First sounds and sentences | 1 to 4 | Say and understand a first set of useful sentences. Know the vowels. |
| B. Reading begins | 5 to 9 | Read common words in script. Know the consonants, vowel signs and special signs. |
| C. Real words in script | 10 to 13 | Read stacked conjuncts. Use basic sentences about food and requests. |
| D. Everyday use | 14 to 17 | Use a small set of verbs in the present, past and future. Handle time, money, numbers and a short text. |

### How script is taught beside speech

1. **Sound before shape.** The learner hears a sound and says it before the letter appears. This follows the speech-first decision.
2. **Words carry the letters.** A letter appears first in a word the learner already says. Early on, the word also shows its romanization. The romanization that learners see is the casual form (A8). It fades as the learner learns the letters. Any contrast drill (for example in units 4, 5, 6 and 9) may use ISO 15919 as a note, where the casual form cannot tell two sounds apart (for example ṭ and t).
3. **Four skills are separate (P6).** Each letter has a listening item and a reading item. Speaking items ask the learner to listen and repeat. They are not scored. Writing in the Core track means choosing, matching or tracing (A13), and the typing preview. Typing practice continues in the Digital-writing track.
4. **Review is automatic (P8).** Each letter, word and phrase enters the review schedule when met. Quizzes ask the learner to recall, not only to see the answer again (P7).
5. **Reading is graded.** Unit 5 gives the first full words in script. Unit 9 gives words with all the common signs. Unit 17 gives a short text.
6. **Register is marked on every item (P1).** Where the textbook form and the spoken form differ, the unit teaches the spoken form. It notes the other form (for example అమ్మ and తల్లి).
7. **Fonts.** Plan Phase 3 asks for font variety in script lessons. Units 5, 9 and 17 show the same word in at least two fonts. We did not choose the fonts.

### Letter budget (units 3 to 10)

This is a proposal (A3, A4). It orders letters by the words of each unit. It does not follow the chart order. Every consonant is taught in a unit that has a word that uses it, with two exceptions. First, ణ has no core-list word. Second, త, ల and ప are taught in unit 4 with తల (BOD-01, a unit 9 word, read early). They are used in unit 5 words (తలుపు, ఇల్లు). The cap is 8 consonants for each unit. Vowel letters and signs are counted separately. There are 34 consonants. We teach 28 and show 6 for recognition only (ఘ ఝ ఠ ఢ ఙ ఞ). ఋ, ౠ and ృ are recognition only.

| Unit | New letters | New consonants | Total taught |
|---|---|---|---|
| 3 | Vowel letters అ ఆ ఇ ఈ ఉ ఊ ఎ ఏ ఒ ఓ ఐ ఔ | 0 | 0 |
| 4 | త ల మ న ప ర క డ | 8 | 8 |
| 5 | ద గ చ బ వ | 5 | 13 |
| 6 | ళ జ య ట ఫ శ భ స | 8 | 21 |
| 7 | హ | 1 | 22 |
| 8 | ష ధ | 2 | 24 |
| 9 | ఖ ఛ ణ (and recognition only: ఋ ృ ఘ ఝ ఠ ఢ ఙ ఞ) | 3 | 27 |
| 10 | థ | 1 | 28 |

### Reading plan (units 4 to 10)

For each unit: the words read in script, and the words shown as audio plus romanization only. The linguist checked each word letter by letter against the letter budget. A word is read in script only if all its consonants are taught. It must have no true conjunct (a doubled consonant is allowed from unit 5). It must have no visible virama. The lists below are the unit's own speech words and the words of earlier units. They are not complete lists of all words that become readable.

| Unit | Read in script | Audio and romanization only |
|---|---|---|
| 4 | తల | All other words of the unit (for example నేను, ఎవరు). The learner reads syllables only. |
| 5 | అమ్మ, నాన్న, అక్క, అన్న, చెల్లి, తమ్ముడు, అమ్మమ్మ, నానమ్మ, ఇల్లు, గది, తలుపు, మంచం, ఇది, అది, నేను, నువ్వు, మీరు, వాడు, ఆమె, మనం, మేము, ఇక్కడ, అక్కడ, అవును, కాదు, లేదు, ఆగండి, అండి, గారు, ఏమండీ | Words that need a later letter or a conjunct: తాతయ్య, అన్నయ్య, సారీ, నమస్కారం |
| 6 | అన్నం, నీళ్ళు, పాలు, పెరుగు, మజ్జిగ, నెయ్యి, ఉప్పు, కారం, దోశ, మాంసం, టీ, కాఫీ, భోజనం, నాకు, కావాలి, వద్దు | None in the unit's speech list. Later words: ఇడ్లీ, బిర్యానీ, చికెన్. |
| 7 | ఒక్కటి, రెండు, మూడు, నాలుగు, ఐదు, ఆరు, ఏడు, ఎనిమిది, తొమ్మిది, పది, పదకొండు, పన్నెండు, ఇరవై, పదమూడు, పదిహేను, పదహారు, పదిహేడు, పద్దెనిమిది, పంతొమ్మిది, పందొమ్మిది, ఇద్దరు, ముగ్గురు, నలుగురు, ఐదుగురు, ఎన్ని, ఎంత | పద్నాలుగు (conjunct, read in unit 10) |
| 8 | తల్లి, పిల్లలు, పిల్లవాడు, పాప, బాబు, మనిషి, మగవాడు, ఆడది, మహిళ, పెళ్ళాం, పెళ్ళి, బామ్మ, కుటుంబం, బంధువులు, తోబుట్టువు, పక్కింటివాళ్ళు | Conjuncts (read in unit 10): తండ్రి, స్త్రీ, స్నేహితుడు, స్నేహితురాలు, మాస్టారు. Visible virama (read in unit 11): ఫ్రెండ్, దోస్త్, టీచర్, డాక్టర్ |
| 9 | ముఖం, చెవి, నోరు, నాలుక, గడ్డం, మీసం, నుదురు, కనుబొమ్మ, చెంప, వేలు, అరచేయి, ఛాతీ, గుండె, వీపు, కడుపు, ఎముక | రక్తం (conjunct, read in unit 10) |
| 10 | క్షమించండి, స్వాగతం, జాగ్రత్త, నమస్కారం, నమస్తే, ధన్యవాదాలు, శుభాకాంక్షలు (read ahead from unit 13), అర్థమైంది, పద్నాలుగు, తండ్రి, స్త్రీ, స్నేహితుడు, మాస్టారు, రక్తం, ఇడ్లీ, బిర్యానీ | Visible virama (read in unit 11): థాంక్స్, ఫ్రెండ్, దోస్త్, టీచర్, డాక్టర్, చికెన్ |

The spelling of each word is the spelling of the core list or the seed. Some seed spellings are open questions (core list questions). The word-list bead rechecks these lists. కాఫీ and ఉల్లిపాయ are also checked there.

## 4. Separate script path

The script path is a view of the Core track. It uses the script strands. It does not need a separate content set.

| Script path step | Core units used | Result |
|---|---|---|
| S1. Vowels | 3 | Recognise and sound the vowel letters. |
| S2. First consonants | 4, 5 | Recognise and sound the first 13 consonants. |
| S3. Vowel signs, ం and doubling | 5 | Read a consonant with each vowel sign. Read ం and doubled consonants. |
| S4. The rest of the consonants | 6, 7, 8, 9 | Recognise and sound all taught consonants. Units 7 to 9 add reading of number, kin and body words. |
| S5. Rare letters and reading fluency | 9 | Recognise ఋ, ృ, ఘ, ఝ, ఠ, ఢ, ఙ and ఞ. Read words of all shapes from units 5 to 8. |
| S6. Stacked conjuncts and the visible virama | 10, 11 | Read common stacked conjuncts and vattu shapes. Read the visible virama in loan words. |
| S7. Reading practice | 12, 13, 14, 17 | Read short words, sentences and a text. |

The script path shows each word with its meaning and audio. It does not ask the learner to speak the sentences of the speech strand. Plan Phase 4 adds an interactive script combiner. That is outside this outline.

## 5. Quiz types

Plan Phase 3 names four types: recognition, recall, listening and typing. Core units use them as follows.

| Type | What the learner does | Core use |
|---|---|---|
| Recognition | Pick the right answer from choices (a letter, a word, a meaning). | All units. |
| Recall | Give the answer from memory. The answer is a word or a letter name. | All units. Answers in casual romanization are accepted for the whole Core track (A8, H2). |
| Listening | Hear a sound, word or sentence. Pick or give what it is. | All units. Required in units 1 to 4. |
| Typing | Type a Telugu answer with the on-screen keyboard. | Only a preview in units 13 and 17. Full typing practice belongs to the Digital-writing track. Format: [ADR-0010](adr/0010-lesson-and-quiz-format.md) section 5, rule 14. |
| Matching | Pair letters with sounds, or words with meanings. | Script strands. Our addition (not in the plan). |
| Order | Put words or letters in order. | Units 11 to 17. Our addition (not in the plan). |
| Tracing | Trace a letter with a finger. | Letter units. Our addition (A13). Always has a non-gesture alternative. |

For recall quizzes the app compares the answer as keyboard.md section 6 describes. Design A (bead OtherTongue-mny): any listed romanization matches. The main form shown to the learner is the casual messaging romanization. When the learner types another listed form, the app shows the other forms. ISO 15919 is stored, not the default display. The spec changes are in bead OtherTongue-aev.

## 6. Units

Each unit has goals, a speech strand, a script strand, corpus topics, quiz types, principles and assumptions. Core-list codes (for example `GRT-01`) refer to rows in the core entry list. The rows are candidates. A candidate is not in the corpus until a collector bead adds it and the speaker checks it. Telugu words in this section come from the list or the seed. They are unverified (A14).

### Stage A. First sounds and sentences

#### Unit 1. Hello and my name

- **Lessons.** 4 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 14 new items. The first lesson (day one) has 5 items and no reviews. The other 3 lessons have about 3 new items each.
- **Goals.**
  - Greet someone.
  - Say and ask a name.
  - Say "yes" and "thank you".
  - Say a set of 3 to 5 sentences in the first lesson (P11).
- **Speech strand.** A dialogue: two people meet.
  - First lesson (day one): GRT-01 (నమస్కారం), PHR-01 and PHR-02 (name), GRT-08 or GRT-09 (thanks), PHR-23 (అవును).
  - Later lessons: GRT-02 to GRT-07 (greetings, "how are you", "I am fine", "what is the news").
  - Short note on the address words GRT-13 to GRT-15 (ఏమండీ, అండి, గారు).
  - Short note on the pair GRT-04 and GRT-05 (polite and informal "how are you").
  - GRT-17 (శుభోదయం) waits for the speaker (core list question 9). Do not teach it as speech before then.
- **Script strand.** None required. All words appear in script beside the casual romanization. The learner hears and repeats. The learner meets the shape of the script and its direction (left to right).
- **Corpus topics.** GRT, PHR.
- **Quiz types.** Listening, recognition, recall (casual form accepted).
- **Principles.** P1, P2, P6, P7, P8, P11, P12.
- **Assumptions.** A1, A7, A9, A15. The list marks the register of the thanks words (GRT-08 and GRT-09). The speaker checks it.

#### Unit 2. Goodbyes and politeness

- **Lessons.** 4 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 11 new items, at most 3 new items for each lesson.
- **Goals.**
  - Say goodbye and "take care".
  - Say "sorry", "never mind" and "welcome".
  - Say "OK", "no" and "there is not".
- **Speech strand.** A dialogue: two people part. GRT-11 and GRT-12 (sorry), GRT-16 (స్వాగతం), PHR-22, PHR-24 and PHR-25 (OK, no, there is not), GRT-19 to GRT-22 and GRT-24 (goodbyes, "take care", "never mind"). Unit 1 gives the address words, so the dialogue uses them.
- **Script strand.** None required. Same as unit 1.
- **Corpus topics.** GRT, PHR.
- **Quiz types.** Listening, recognition, recall (casual form accepted).
- **Principles.** P1, P2, P6, P7, P8, P12.
- **Assumptions.** A1, A7, A9, A15. Core list question 10 (the form of "never mind") waits for the speaker.

#### Unit 3. Vowels and help phrases

- **Lessons.** 10 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 28 new items (9 family words, 7 phrases, 12 vowel letters), at most 3 new items for each lesson.
- **Goals.**
  - Hear and say the short and long vowels and the diphthongs.
  - Know the vowel letters.
  - Say a few phrases that keep a conversation going.
- **Speech strand.** Family words from the seed (అమ్మ, నాన్న, అక్క, అన్న, తమ్ముడు, చెల్లి, తాతయ్య, అమ్మమ్మ, నానమ్మ). Help phrases PHR-03 to PHR-09 (I do not know, I know, I do not understand, I understood, say it again, speak slowly, do you know Telugu). The learner learns words when needed (pedagogy.md section 4).
- **Script strand.** The independent vowel letters అ ఆ ఇ ఈ ఉ ఊ ఎ ఏ ఒ ఓ ఐ ఔ. An independent vowel letter stands at the start of a word. After a consonant the learner meets the sign instead (unit 5). So this unit gives listening and recognition of vowels at the start of words. Learners see the casual form of the long vowels. ISO 15919 stores them as `ē` and `ō` (romanization.md section 2.2). Pairs that differ by vowel length wait for unit 5, when the signs make them readable. No sound quiz step of this unit holds both a short vowel letter and its long partner ([lessons spec](specs/lessons.md), "Short and long vowels").
- **Corpus topics.** FAM (seed words), PHR.
- **Quiz types.** Listening (which vowel do you hear), matching (sound to letter), recognition, tracing (A13), recall with the casual form.
- **Principles.** P1, P6, P7, P8, P12.
- **Assumptions.** A5, A13.

#### Unit 4. Who, what, where: asking and pointing

- **Lessons.** 9 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 27 new items (19 speech items, 8 letters), at most 3 new items for each lesson.
- **Goals.**
  - Ask and answer simple questions.
  - Point to things and places.
  - Say "I", "you", "this", "that", "here" and "there".
  - Read the first 8 consonants with the inherent vowel అ.
- **Speech strand.** Pronouns WRD-01 to WRD-08. Question words PHR-12 to PHR-17 and PHR-11 (ఎక్కడ ఉంది?). Pointing words WRD-09 to WRD-12. That is 19 items, about 3 for each lesson.
- **Script strand.** The 8 letters of the letter budget: త ల మ న ప ర క డ. The learner reads syllables (letter plus inherent vowel). The only whole word read in script is తల (BOD-01). All other words of the unit show audio plus romanization. A first contrast drill (proposed): the syllables త and డ. The pairs ద/డ and ట/త follow in units 5 and 6. ISO 15919 appears only as a note inside contrast drills (the casual form is the main display, A8).
- **Corpus topics.** PHR, WRD.
- **Quiz types.** Listening, recognition, recall (casual form accepted), matching (letter to sound), tracing (A13).
- **Principles.** P1, P6, P7, P8, P10, P11.
- **Assumptions.** A3, A4, A8, A15. Whole-word reading starts in unit 5.

### Stage B. Reading begins

#### Unit 5. Vowel signs, anusvara and doubling

- **Lessons.** 8 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 22 new items (4 words, 11 vowel signs, the anusvara, doubling and 5 consonants), at most 3 new items for each lesson.
- **Goals.**
  - Read a consonant with every vowel sign (ా ి ీ ు ూ ె ే ొ ో ై ౌ).
  - Read ం (anusvara) and doubled consonants.
  - Read the 5 new consonants ద గ చ బ వ.
  - Read the first real words in script.
- **Speech strand.** Home words WRD-13 to WRD-16 (ఇల్లు, గది, తలుపు, మంచం). The seed family words from unit 3. A dialogue: showing a house.
- **Script strand.**
  - The vowel signs on the 13 consonants known so far (letter budget).
  - A consonant with no sign has the inherent vowel అ. Show the rule after several examples (P4).
  - The anusvara ం. Learners see its casual form. ISO 15919 stores it as `ṁ` (romanization.md section 2.1).
  - Doubled consonants (for example క్క, త్త, మ్మ). They are a special case of the stacked conjunct: the second letter takes its subscript shape. The learner reads each as the same sound twice. Unit 10 generalises this to different consonants.
  - Pairs that differ by vowel length (for example the signs ి and ీ). The speaker supplies the pairs (question S7). We did not make them.
  - Words read in script: see the reading plan in section 3. Show each word in two fonts.
- **Corpus topics.** WRD (home, pronouns, pointing), FAM (seed words).
- **Quiz types.** Recognition, matching (sign to sound), recall (casual form accepted), listening (which syllable), tracing (A13).
- **Principles.** P1, P4, P6, P7, P8, P10.
- **Assumptions.** A4, A12, A13, A15.

#### Unit 6. Food words and 8 more letters

- **Lessons.** 8 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 23 new items (13 food words, 2 phrases, 8 letters), at most 3 new items for each lesson.
- **Goals.**
  - Name basic food and drink.
  - Ask for something and refuse it politely.
  - Read the 8 new consonants ళ జ య ట ఫ శ భ స.
  - Tell ళ from ల by ear.
- **Speech strand.** FOO-01 to FOO-08, FOO-17, FOO-23, FOO-32 to FOO-34 (cooked rice, water, milk, curd, buttermilk, ghee, salt, chilli powder or spice, dosa, meat, tea, coffee, meal). PHR-20 and PHR-21 (నాకు కావాలి, నాకు వద్దు). A dialogue: asking for water and tea.
- **Script strand.** Each new letter is taught in a word of this unit:
  - ళ in నీళ్ళు
  - జ in మజ్జిగ
  - య in నెయ్యి
  - ట in టీ
  - ఫ in కాఫీ
  - శ in దోశ
  - భ in భోజనం
  - స in మాంసం

  ళ and ల get a listening contrast drill. ఱ is not taught. Show the casual spellings from romanization.md.
- **Corpus topics.** FOO, PHR.
- **Quiz types.** Listening, matching, recognition, recall (casual form accepted), tracing (A13).
- **Principles.** P1, P6, P7, P8, P10, P12.
- **Assumptions.** A3, A4. The food rows depend on bead i3w.41. Where synthetic speech says a colloquial form wrongly, the speaker corrects it: re-spell the input, regenerate, or record (A9).

#### Unit 7. Numbers 1 to 20 and counting

- **Lessons.** 13 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 37 new items (words, the letter హ and the digits). The unit was flagged as heavy, so it is the second longest unit. At most 3 new items for each lesson.
- **Goals.**
  - Say and understand the numbers 1 to 20 (20 is a seed item).
  - Count things and people.
  - Ask "how many?" and "how much?".
  - Read the new consonant హ.
- **Speech strand.** Numbers 1 to 12 and 20 from the seed. NUM-01 to NUM-07 (13 to 19). Counting people NUM-23 to NUM-26 (ఇద్దరు, ముగ్గురు, నలుగురు, ఐదుగురు). NUM-29 (ఒక), NUM-30 and NUM-31 (ఎన్ని, ఎంత). A dialogue: buying two or three things.
- **Script strand.** Read number words. హ is taught in పదిహేను, పదహారు and పదిహేడు. పద్నాలుగు (NUM-02) has a conjunct, so it shows audio plus romanization until unit 10. Recognise the digits ౦ to ౯ (A6).
- **Corpus topics.** NUM.
- **Quiz types.** Listening (dictation of a number, choose the digit), recognition, recall (casual form accepted), matching (word to digit).
- **Principles.** P1, P6, P7, P8, P11.
- **Assumptions.** A6, A15. The spoken forms of 15 (the row note in NUM-03) and 19 (core list question 3) need the speaker. Finish the unit after the speaker answers.

#### Unit 8. People and family

- **Lessons.** 8 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 24 new items (22 words and 2 letters), at most 3 new items for each lesson.
- **Goals.**
  - Name close relatives.
  - Use the right word for the speaker's gender and the relative's side.
  - Know a few address words.
  - Read the new consonants ష and ధ.
- **Speech strand.** Close kin from the FAM topic (the seed kin words were met in unit 3): FAM-01 to FAM-15, FAM-17, FAM-19, FAM-21, FAM-22 and FAM-33 to FAM-35 (family, relatives, sibling). The app teaches kinship with kin paths (`M.B`, `F.eB`), as docs/specs/kinship.md defines. FAM-23 to FAM-32 (aunt, uncle, cross-cousin and in-law terms) appear as a short culture note only. Unit AP2 teaches them in full (section 15).
- **Script strand.** ష is taught in మనిషి and ధ in బంధువులు. The learner reads only kin words that have no conjunct and no visible virama (reading plan, section 3). The others show audio plus romanization until unit 10 (conjuncts) and unit 11 (loan words).
- **Corpus topics.** FAM.
- **Quiz types.** Recognition, recall (casual form accepted), listening, matching (term to kin path).
- **Principles.** P1, P6, P7, P8, P12. P12 matters most: the unit has notes on politeness, kinship and region.
- **Assumptions.** A7, A15. The meaning of some terms depends on the speaker's gender and side (kinship.md). The unit follows the speaker's answers to the kinship questions.

#### Unit 9. Body words and the last letters

- **Lessons.** 17 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 50 new items (words, 3 letters and 8 recognition-only letters). The unit was flagged as heavy, and it is the longest unit. At most 3 new items for each lesson. The human may ask for a split at G1.
- **Goals.**
  - Name the parts of the body.
  - Read the new consonants ఖ and ఛ, and know ణ.
  - Recognise ఋ, ృ, ఘ, ఝ, ఠ, ఢ, ఙ and ఞ.
  - Read words of all the shapes from units 5 to 8.
- **Speech strand.** Body words BOD-01 to BOD-18 (తల, ముఖం, చెవి, నోరు, ఎముక, రక్తం and the rest) with the seed's body words. Second-pass body words మణికట్టు and దుకాణం (a word) use ణ. They are word-list candidates for it. A phrase: PHR-18 (ఏమైంది?). A dialogue: "what happened?". A body-part game in the quiz.
- **Script strand.**
  - ఖ is taught in ముఖం and ఛ in ఛాతీ.
  - ణ is taught as a letter drill only. No word of the core list uses it. The word-list bead may add one.
  - ఋ, ృ, ఘ, ఝ, ఠ, ఢ, ఙ and ఞ are for recognition only (A5).
  - రక్తం (BOD-18) has a conjunct. It shows audio plus romanization until unit 10.
  - ళ్ళ and ళ్ల as variants. The core list uses ళ్ళ. romanization.md has the rule.
  - Show each word in at least two fonts.
- **Corpus topics.** BOD, PHR.
- **Quiz types.** Recognition, recall (casual form accepted), matching, listening.
- **Principles.** P1, P4, P6, P7, P8, P10.
- **Assumptions.** A5, A8, A15. ఁ is not taught: the speaker sees it only in old books (keyboard.md Q-N4). No word read in script in units 1 to 10 has a visible virama or ః.

### Stage C. Real words in script

#### Unit 10. Stacked conjuncts I

- **Lessons.** 6 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 18 new items (words, the letter థ and conjunct groups), at most 3 new items for each lesson.
- **Goals.**
  - Read true stacked conjuncts, where the second consonant takes a smaller shape (vattu) below or beside the first.
  - Read conjuncts in words the learner already says.
  - Read the new consonant థ.
- **Speech strand.** FOO-09 to FOO-16 and FOO-18 to FOO-20 (sugar, oil, dal, thin dal soup (the form is an open question, core list question 8), curry, vegetables, roti, idli, pickle, biryani). A dialogue: ordering a meal.
- **Script strand.** Conjunct forms, drawn from words the learner already says. Each word uses only letters from the letter budget.

  Words from earlier units: క్షమించండి (GRT-11), స్వాగతం (GRT-16), జాగ్రత్త (GRT-22), నమస్కారం (GRT-01), నమస్తే (GRT-02), ధన్యవాదాలు (GRT-08), శుభాకాంక్షలు (GRT-23, read ahead from unit 13), అర్థమైంది (PHR-06, teaches థ), పద్నాలుగు (NUM-02), తండ్రి (FAM-02), స్త్రీ (FAM-10), స్నేహితుడు (FAM-14), మాస్టారు (FAM-19), రక్తం (BOD-18).

  Words of this unit: ఇడ్లీ and బిర్యానీ. Teach the conjuncts in groups of similar shape. Do not teach every possible conjunct. The group list is our proposal, not a frequency count. Doubling and the anusvara are taught in unit 5. రాత్రి and సాయంత్రం are new words in unit 14, so they are not used here.
- **Corpus topics.** FOO, GRT.
- **Quiz types.** Recognition (which conjunct is in the word), matching (conjunct to its parts), recall (casual romanization accepted, A8), listening.
- **Principles.** P1, P4, P6, P7, P8, P10.
- **Assumptions.** A4, A8, A15.

#### Unit 11. Stacked conjuncts II and loan words

- **Lessons.** 6 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 16 new items, at most 3 new items for each lesson.
- **Goals.**
  - Read words with less common conjuncts.
  - Read short sentences.
  - Read English loan words in Telugu script.
- **Speech strand.** The first sentences with verbs: ఉండు, వెళ్ళు, వచ్చు, చేయు (VRB-01 to VRB-04) in spoken forms. Patterns: "I am", "there is", "there is no". Loan words from the list: FAM-16 (ఫ్రెండ్), FAM-18 (టీచర్), FAM-20 (డాక్టర్), FOO-24 (చికెన్), FOO-26 (టమాటా). A dialogue: "Where are you going?".
- **Script strand.** More conjuncts in context. Read short sentences from the speech strand with no romanization. The visible virama appears in loan words such as ఫ్రెండ్ (FAM-16).
- **Corpus topics.** VRB, FAM, FOO.
- **Quiz types.** Recognition, recall (casual romanization accepted, A8), order (put the sentence words in order), listening.
- **Principles.** P1, P4, P6, P7, P10, P11.
- **Assumptions.** A8, A12. The spoken forms of verbs are the target. The citation forms are shown as dictionary forms (P1). The speaker confirms the spoken forms.

#### Unit 12. Food and eating

- **Lessons.** 6 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 16 new items, at most 3 new items for each lesson.
- **Goals.**
  - Talk about meals.
  - Say what you eat and drink.
  - Say "I am hungry", "it is good" and "I do not want it".
  - Ask for food politely.
- **Speech strand.** FOO-21, FOO-22 and FOO-24 to FOO-31 (egg, fish, chicken, onion, tomato, potato, chilli, fruit, banana, mango). Verbs తిను, తాగు, వండు (VRB-05, VRB-06, VRB-35). Phrases PHR-27 (ఆకలేస్తోంది; the spoken form is open, core list question 11), PHR-28 (బాగుంది) and PHR-30 (అయిందా?). A dialogue: at a table with family.
- **Script strand.** Read a menu-style list and a printed shop sign. Read words with the conjuncts of units 10 and 11.
- **Corpus topics.** FOO, VRB, PHR.
- **Quiz types.** Recognition (menu to meaning), recall (casual romanization accepted, A8), listening, matching.
- **Principles.** P1, P6, P7, P8, P12 (note on food words that differ by region).
- **Assumptions.** A7, A8. Open region questions: FOO-12 (చారు or రసం) and FOO-27 (బంగాళదుంప or ఆలుగడ్డ). The unit follows the speaker.

#### Unit 13. Requests and a first typing preview

- **Lessons.** 6 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 14 new items. The count gives 5 lessons. We keep 6 for the optional typing preview. At most 3 new items for each lesson.
- **Goals.**
  - Make polite requests.
  - Say "please", "wait", "help me", "let us go", and congratulations or best wishes (GRT-23).
  - Read short requests in script.
  - Type 3 to 5 short words with the on-screen keyboard (a preview).
- **Speech strand.** GRT-10 (దయచేసి), GRT-23 (శుభాకాంక్షలు), PHR-26 (ఆగండి), PHR-29 (వెళ్దాం), PHR-31 (సహాయం చేయండి), PHR-32 and PHR-33 (చాలా, కొంచెం). Verbs VRB-11, VRB-12, VRB-15, VRB-16 (give, take, buy, sell). Imperative forms: casual and polite. A dialogue: asking a stranger for help.
- **Script strand.** Reading whole sentences. The typing preview is optional. keyboard.md Q2 puts typing quizzes in the Digital-writing track. Format: [ADR-0010](adr/0010-lesson-and-quiz-format.md) section 5, rule 14.
- **Corpus topics.** GRT, PHR, VRB.
- **Quiz types.** Recognition, recall (casual romanization accepted, A8), order, listening, typing (preview).
- **Principles.** P1, P5 (preview), P6, P7, P8, P10, P11, P12 (politeness and the imperative).
- **Assumptions.** A8, A12. The optional typing preview was agreed by the human (H6).

### Stage D. Everyday use

#### Unit 14. Time, days and places

- **Lessons.** 6 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 12 new items. The count gives 4 lessons. We keep 6 for reading the new conjunct words. At most 3 new items for each lesson.
- **Goals.**
  - Say the time of day.
  - Say "today", "tomorrow", "yesterday" and "now".
  - Name two common places.
  - Ask "what time is it?".
- **Speech strand.** WRD-17 and WRD-18 (ఊరు, బడి), WRD-21 to WRD-28 (day, morning, evening, night, now, today, tomorrow, yesterday), PHR-19 (ఎన్ని గంటలు?), GRT-18 (శుభరాత్రి). Days of the week and months are in the second pass of the core list, not in the 255 rows. They wait for a collector bead. A dialogue: making a plan.
- **Script strand.** Read time and place words, and simple schedules. రాత్రి and సాయంత్రం are new words here. The learner meets their conjuncts with audio and romanization first, then reads them.
- **Corpus topics.** WRD, PHR, GRT.
- **Quiz types.** Recognition, recall (casual romanization accepted, A8), listening, order.
- **Principles.** P1, P6, P7, P8, P12.
- **Assumptions.** A7. The word for "morning" (WRD-22) is an open question for the speaker (core list question 12). WRD-18 (బడి or స్కూలు) is open too (question 13).

#### Unit 15. A small set of verbs: present, past, future

- **Lessons.** 8 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 15 new items. The count gives 5 lessons. We keep 8 for substitution drills. At most 3 new items for each lesson.
- **Goals.**
  - Use 8 to 10 common verbs in the present, past and future.
  - Say "I go", "I went" and "I will go".
  - Use the polite and the casual forms.
  - Use a negative form.
- **Speech strand.** A small set of high-frequency verbs from VRB. Our candidate set is ఉండు, వెళ్ళు, వచ్చు, చేయు, తిను, తాగు, చూడు, చెప్పు and ఇవ్వు (VRB-01 to VRB-07, VRB-09, VRB-11). The speaker confirms the set (question S8). Agreed (H4): the other 27 VRB rows move to the Applied and Advanced tracks, or to extra vocabulary in units 11 to 14. WRD-20 (పని) is taught here with the verbs. Use small substitution drills (P10). State the pattern after 3 to 5 examples (P4).
- **Script strand.** Read and choose the verb endings that the speaker lists. We do not publish an endings list here. The speaker supplies it (question S9). Reading sentences of two clauses.
- **Corpus topics.** VRB, WRD.
- **Quiz types.** Recognition, recall (casual romanization accepted, A8), order, listening, matching (pronoun to ending). Short substitution drills.
- **Principles.** P1, P4, P6, P7, P8, P10.
- **Assumptions.** A2, A12. The list rows are citation forms, not spoken forms. The speaker confirms the spoken conjugations. Depth goes to the Advanced track.

#### Unit 16. Big numbers, money and shopping

- **Lessons.** 9 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has about 26 new items, at most 3 new items for each lesson.
- **Goals.**
  - Say and understand numbers to 1000.
  - Ask a price.
  - Understand a price in spoken form.
- **Speech strand.** NUM-08 to NUM-22 (tens plus units, 99, 101, 110, 150, 200 to 900, 1000), NUM-27 and NUM-28 (సగం, పావు). The seed tens 30 to 90 and 100 (the seed spellings of 30, 70 and 90 are open, core list question 2). PHR-10 (ఇది ఎంత?), PHR-20 (నాకు కావాలి). WRD-19 (డబ్బు). A dialogue: at a shop.
- **Script strand.** Read prices and number words. Compare written forms (for example రెండు వందలు) with spoken forms (for example రెండొందలు). Digits ౦ to ౯ appear again on price tags (A6).
- **Corpus topics.** NUM, PHR, WRD.
- **Quiz types.** Listening (dictation), recognition, recall (casual romanization accepted, A8), matching, order.
- **Principles.** P1, P6, P7, P8, P12.
- **Assumptions.** A6, A7. The core list has open questions on 200 to 900 (question 1) and on 90 (question 2). The unit waits for them. The spoken form is the target (P1). The written form is a variant.

#### Unit 17. Reading a short text and the Core check

- **Lessons.** 4 lessons. Each lesson with its due reviews is at most 15 minutes (A15, estimate, untimed). The unit has no new items. The lessons are review and a short text.
- **Goals.**
  - Read a short text: a sign, a menu or a message.
  - Review all letters.
  - See the result for each measured skill.
- **Speech strand.** A long dialogue that uses phrases from units 1 to 16. A review quiz mixes all topics, with spaced items due. Culture note: how people mix English and Telugu in speech and in text.
- **Script strand.** A short text of 3 to 5 lines, shown in at least two fonts. The text is original and made up for the lesson. It may be styled as a sign or a menu. Do not use a photo of a real sign unless its licence allows it (a human check). The text uses only letters and conjuncts taught in units 3 to 11.
- **Corpus topics.** All Core topics (NUM, FAM, BOD, FOO, GRT, PHR, VRB, WRD).
- **Quiz types.** Recognition, recall (casual romanization accepted, A8), listening, typing (preview), order. The skill report shows what quizzes measure: listening and reading. Speaking and writing are not measured in the Core track. The report says "practised" for them, with counts of items done. The typing preview is the exception: it is writing practice, but v1 adds no count and no level for it ([ADR-0010](adr/0010-lesson-and-quiz-format.md) section 5, rule 14). Our recommendation. Add a self-report item type only if the human asks.
- **Principles.** P1, P5 (preview), P6, P7, P8, P14.
- **Assumptions.** A2, A8, A9. Unit 17 is the end of the track for gate G3. It does not state a proficiency level (P14).

## 7. Coverage of the core entry list

Every row of the 255 is placed below, or listed as a gap.

| Topic | Units | Rows and notes |
|---|---|---|
| GRT (24) | 1, 2, 13, 14 | GRT-01 to GRT-09 and the notes GRT-13 to GRT-15 in unit 1. GRT-11, GRT-12, GRT-16, GRT-19 to GRT-22 and GRT-24 in unit 2. GRT-10 and GRT-23 in unit 13. GRT-18 in unit 14. GRT-17 waits for the speaker. |
| PHR (33) | 1, 2, 3, 4, 6, 9, 12, 13, 14, 16 | PHR-01, 02 and 23 in unit 1. PHR-22, 24 and 25 in unit 2. PHR-03 to 09 in unit 3. PHR-11 to 17 in unit 4. PHR-20 and 21 in unit 6 (and 20 again in unit 16). PHR-18 in unit 9. PHR-27, 28, 30 in unit 12. PHR-26, 29, 31 to 33 in unit 13. PHR-19 in unit 14. PHR-10 in unit 16. |
| FAM (35) | 3, 8, 11 | Seed words in unit 3. FAM-01 to FAM-15, 17, 19, 21, 22, 33 to 35 in unit 8. FAM-16, 18, 20 (loans) in unit 11. FAM-23 to FAM-32 (kin and in-law terms) are a culture note in unit 8. Unit AP2 teaches them in full (section 15). |
| NUM (31) | 7, 16 | NUM-01 to 07, 23 to 26, 29 to 31 in unit 7. NUM-08 to 22, 27, 28 in unit 16. |
| BOD (18) | 9 | BOD-01 to BOD-18. The seed adds 21 more words. |
| FOO (34) | 6, 10, 11, 12 | FOO-01 to 08, 17, 23, 32, 33, 34 in unit 6. FOO-09 to 16, 18 to 20 in unit 10. FOO-24 and 26 also in unit 11 as loans. FOO-21, 22, 24 to 31 in unit 12. |
| VRB (40) | 11, 12, 13, 15 | VRB-01 to 04 in unit 11. VRB-05, 06, 35 in unit 12. VRB-11, 12, 15, 16 in unit 13. A set of 9 in unit 15 (agreed, H4). 27 rows have no Core unit: VRB-08, 10, 13, 14, 17 to 34, and 36 to 40 (unit AP1, section 15). |
| WRD (40) | 4, 5, 14, 15, 16 | WRD-01 to 12 in unit 4. WRD-13 to 16 in unit 5. WRD-17, 18, 21 to 28 in unit 14. WRD-20 in unit 15. WRD-19 in unit 16. WRD-29 to 40 have no Core unit (agreed: Applied track, unit AP8, section 15; H4). |

**Gaps.**

- Colours, size and weather words (WRD-29 to WRD-40) have no Core unit. Unit AP8 teaches them (section 15). They could also fit into units 5, 12 and 14 as extra vocabulary (H4).
- 27 VRB rows have no Core unit: VRB-08, 10, 13, 14, 17 to 34, and 36 to 40. Unit AP1 teaches them (section 15; H4).
- The second-pass items of the core list have no unit. They are 7 body words, 3 family words, 6 food words, 6 greeting items, 1 phrase, 6 verbs, 14 other words plus the days of the week, and the numbers lakh, crore and ordinals. Section 15 gives each of them a home in Part 2. A later bead places them in lessons.

## 8. Links to pedagogy principles

| Principle (pedagogy.md section 9) | Where the Core track applies it |
|---|---|
| P1. Speech people use today | Every speech strand. The spoken form is the target and the textbook form is a note. |
| P2. Core track: sounds, script, grammar | The whole track. |
| P3. Applied track: conversation | A short dialogue in most units. The Applied track continues them (section 11). |
| P4. Rule after 3 to 5 examples | Units 5, 10, 11, 15. |
| P5. Digital-writing track | The typing preview in units 13 and 17. The track itself is in section 13. |
| P6. Four skills are separate | Each letter and word has listening, reading, speaking and writing items. Unit 17 reports the measured skills and marks the others as practised. |
| P7. Retrieval over re-reading | Recall quizzes in every unit. |
| P8. Spaced review for every item | Every letter, word and phrase enters review when met. Unit 17 mixes due items. |
| P9. Short daily sessions | A2 and A15: each lesson takes at most 15 minutes. |
| P10. Drills in small amounts | Units 4, 5, 6, 9, 10, 11, 13, 15. |
| P11. Start speaking early | Unit 1 on day one. Units 4, 7, 11 and 13 also use it. |
| P12. Culture is part of the lesson | Units 1, 2, 3, 6, 8, 12, 13, 14, 16. |
| P13. Set goals by task | The units follow tasks. Choice of goal is part of the Applied track. |
| P14. Claim only what we measure | The unit 17 report. No ILR levels and no promise of fluency or duration. |
| P15. Record what we could not verify | All assumptions and open questions are in this file. |
| P16. Fix the mistake | Recall quizzes in every unit, and the typing preview. |

## 9. Open questions

### For the human (gate G1)

The human answered all of these in chat on 2026-12-06. All are closed. H1 and H3 still leave a later choice at gate G1, as the answers say.

| # | Question | Our recommendation | Answer |
|---|---|---|---|
| H1 | A2 and gate G3: the Core track has 132 lessons that we expect to take up to 15 minutes each, with reviews inside the 15 minutes (A15). That is about 26 weeks at 5 lessons each week, and about 44 weeks at 3 lessons each week. Gate G3 needs alpha users to finish the Core track. Do we keep the full track for G3, finish a first slice (units 1 to 9, 81 lessons, about 16 weeks at 5 lessons each week) first, or cut the track? | Keep the units. Define units 1 to 9 as a first slice. Decide the G3 scope at G1. | Human, 2026-12-06: agree. Keep the units, define the first slice, decide the G3 scope at G1. After the split of unit 1 (H3) the first slice is units 1 to 9. It has the same content as "units 1 to 8" before the split. |
| H2 | A8: how do learners answer script items in units 10 to 17? Typing is in the Digital-writing track. A per-unit `allowRomanized` needs a change to keyboard.md 6.4. | Keep romanized recall for the whole Core track. Test script with recognition, matching and order. | Human, 2026-12-06: agree. Romanized recall for the whole Core track. Script is tested by recognition, matching and order. |
| H3 | Unit 1 had 8 lessons and about 25 items. Keep one unit, or split it into two units to show progress sooner? | Split into "hello and name" (4 lessons) and "goodbyes and politeness" (4 lessons). | Human, 2026-12-06: split. Unit 1 is now "Hello and my name" (4 lessons). Unit 2 is "Goodbyes and politeness" (4 lessons). Every later unit number is one higher than before. |
| H4 | Material outside the 17 units: how many verbs does unit 15 teach (we propose 8 to 10), and where do the other 27 VRB rows, the colours, size and weather words (WRD-29 to WRD-40) and the second-pass items go? | Unit 15 teaches 8 to 10 verbs. The rest goes to the Applied and Advanced tracks. | Human, 2026-12-06: agree. Unit 15 teaches 8 to 10 verbs. The rest goes to the Applied and Advanced tracks (bead i3w.30). |
| H5 | Merged into H4. | | Human, 2026-12-06: answered with H4. |
| H6 | Unit 13: keep a typing preview in the Core track, or wait for the Digital-writing track? | Keep an optional preview. | Human, 2026-12-06: agree. Keep an optional typing preview in unit 13. |
| H7 | A13: add tracing (a gesture item, with a non-gesture alternative)? | Yes, with the alternative. | Human, 2026-12-06: agree. Tracing, with a non-gesture alternative. |
| H8 | Bead OtherTongue-mny (design A or B for casual romanization). The answer changes how romanized recall works in the Core track. | The human chooses. | Human, 2026-12-06: first answered "yes", which did not name A or B, so we asked again. Then: design A. Main display form is the casual messaging romanization. Other forms are shown when the user types an alternative. ISO 15919 is stored, not the default display. Follow-up: bead OtherTongue-aev. |
| H9 | A15: does the time for due reviews count inside the 15 minutes of a lesson? If yes, a lesson has fewer new items, so the track has more lessons overall and H1 changes. | Yes. Re-count the lessons after the first alpha test. | Human, 2026-12-06: yes. Due reviews count inside the 15 minutes. Shorten lessons that also have reviews so the total time is under 15 minutes. Applied in this revision, without waiting for an alpha test: a lesson with reviews carries at most 3 new items (A15, estimate). The track went from 113 to 132 lessons. The alpha test still checks the real time. |

### For the speaker (OtherTongue-i3w.31 to i3w.33)

The review sheet is [content/review/2026-12-11-curriculum-outline.md](../content/review/2026-12-11-curriculum-outline.md) (batch 31, 13 questions). The required rows take about 20 minutes. Rows B31-02, B31-03 and B31-05 are "if you have time", and all rows take up to 30 minutes (section 17). S7, S9 and S10 ask for word lists and forms. They are not on the sheet. They go to the content beads. B31-01 to B31-03 are new. They ask about the order of the units, the topics and the Applied units. The other rows map to this section:

| Sheet row | B31-04 | B31-05 | B31-06 | B31-07 | B31-08 | B31-09 | B31-10 | B31-11 | B31-12 | B31-13 |
|---|---|---|---|---|---|---|---|---|---|---|
| Question here | S1 | S2 | S3 | S4 | S5 | S6 | S8 | S12 | S13 | S14 |

| # | Question | Current value | Our proposal | Answer |
|---|---|---|---|---|
| S1 | Does teaching letters in the order of the words (letter budget) suit learners? The chart order goes to the script reference. (keyboard.md Q-N3 is also open.) | A3 as written | Use the word order | |
| S2 | Which 10 words would you teach first to read in script? | None | The speaker lists them | |
| S3 | Are Telugu digits common in signs, films and phones? | Recognition only (A6) | Keep recognition only | |
| S4 | ఋ and ౠ: should learners see them? Is the sign ృ needed for words such as కృష్ణ? (Q-N6 is open.) | Recognition only | Keep recognition only | |
| S5 | ణ: is it a normal letter in your speech and writing, although no core-list word uses it? ఘ ఝ ఠ ఢ ఙ ఞ: recognition only? | ణ letter drill. ఘ ఝ ఠ ఢ ఙ ఞ recognition only | As proposed | |
| S6 | In which order do you teach ం (anusvara) and doubled consonants? Unit 5 teaches them together with the vowel signs. | In unit 5 | As proposed | |
| S7 | Give 5 to 8 pairs of words that differ only by vowel length, for unit 5. | None made | The speaker supplies them | |
| S8 | Is the candidate verb set of unit 15 the right set to teach first? | VRB-01 to 07, 09, 11 | Confirm or change | |
| S9 | Verb endings. Fill the table below with the spoken forms of your speech. | None published | The speaker supplies the forms | |
| S10 | The open core-list questions that units wait on: 200 to 900 (question 1), 90 (question 2), 19 (question 3), thin dal soup (question 8), "good morning" (question 9), the form of "never mind" (question 10), "I am hungry" (question 11), "morning" (question 12), school (question 13). | See the core list | See the core list | |

Verb endings table for S9. The speaker fills each blank.

| Person and number | Present | Past | Future | Negative | Register (casual, neutral or formal) |
|---|---|---|---|---|---|
| I | | | | | |
| we | | | | | |
| you (informal) | | | | | |
| you (polite) | | | | | |
| he, she, it | | | | | |
| they | | | | | |

## Part 2. Applied, Advanced and Digital-writing tracks

Status: draft by the linguist agent, 2026-12-06. Bead: OtherTongue-i3w.30. Not approved. The speaker answers three of the questions in the review sheet of OtherTongue-i3w.31 (S12, S13, S14). The other speaker questions go to the content bead of each unit (section 17). Nothing here is `native-verified`.

Part 1 (sections 1 to 9) is the Core track. Part 2 (sections 10 to 17) has the three other tracks. Part 2 uses the same conventions as Part 1: P1 to P16 (pedagogy.md section 9), A1 to A15 (section 2), Core unit numbers, and core-list codes such as `VRB-08`. Where a unit says "Needs speaker", the Telugu content has no source we trust yet. The speaker must give or check it before the unit is final. Section 14 is the only list of prerequisites. The "Needs first" line of each unit repeats it. Lesson content still needs verification by the speaker before it ships (factory.md hard rule 7).

## 10. Inputs and assumptions for the new tracks

| Input | What it gives |
|---|---|
| [pedagogy.md](pedagogy.md) section 9, P3, P4, P5, P13 | P3: Applied is conversation and media, with a short dialogue or scene and a clear task for each unit. P4: Advanced explains a rule after 3 to 5 examples. P5: Digital-writing teaches the script keyboard and the common casual romanized spellings. P13: learners set goals by task. |
| [plan.md](plan.md) Phase 1 and Phase 3 | Applied (conversation and media), Advanced (grammar depth) and Digital-writing (keyboard) are tracks beside the shared Core. Phase 3 ships the on-screen keyboard v1. |
| Human decision, 2026-12-06 (H4, section 9) | The 27 VRB rows with no Core unit, WRD-29 to WRD-40 and the second-pass items go to the Applied and Advanced tracks. |
| Human decision, 2026-12-06 (bead OtherTongue-6l7.22) | The on-screen Telugu keyboard stays in scope. Reading and writing the script is a key feature, next to understanding and speaking. The app also accepts romanized input as an extra. |
| [specs/keyboard.md](specs/keyboard.md) sections 2, 3, 5, 6 and 13 | The keyboard, its modes, the compare rules and the decisions Q2, Q3, Q10, Q16 and Q-N1 to Q-N6. The Digital-writing track follows these. It does not change them. |
| [specs/romanization.md](specs/romanization.md) sections 4 and 5 | Casual romanization rules and design A: the app accepts only the listed forms. |
| Human decision, 2026-12-06 (pedagogy.md section 10, item 2) | Content under CC BY-NC is reference only. All lesson text is original. |
| Native speaker, 2026-12-06 ([specs/romanization.md](specs/romanization.md) section 1) | Most people type Telugu in Roman letters today. Telugu keyboards are not common. |

### Assumptions for Part 2

| ID | Assumption | Who decides |
|---|---|---|
| T1 | The lesson rule of A15 applies to every unit in Part 2. A lesson with due reviews carries at most 3 new items and takes at most 15 minutes. Lesson counts below are estimates from that rule. We did not time any lesson. | Human |
| T2 | A unit lists the Core units that it needs first. The app suggests them. It does not block the learner (same rule as A10). | ux-designer (note in section 17) |
| T3 | Every unit in Part 2 teaches the spoken form first (P1). It marks the register: colloquial, neutral, formal or old-fashioned. It shows the textbook form as a note. | Linguist |
| T4 | All dialogues, sentences, messages and "film scenes" are original text that we write. We do not copy film lines, songs or social posts. A real clip or photo needs a licence that the human checks. | Human (H11) |
| T5 | Telugu words in Part 2 come from the core entry list, the seed or the linguist's own knowledge. No speaker has checked them (A14). Every Part 2 unit waits for the speaker. The speaker supplies every paradigm and ending. We publish no table of endings or case forms here, the same as S9 for Core. | Speaker |
| T6 | A Part 2 unit does not repeat what a Core unit teaches. It builds on it. | Linguist |
| T7 | In the Digital-writing track, each typing item uses only letters that the learner has met in Core units. The rule is the same as A4. | Linguist |

## 11. Applied track: conversation and media

The Applied track teaches the speech of daily life. Each unit has one scene (a dialogue with audio) and one task, for example "ask the price" or "answer the phone". A learner picks a goal (P13), and the app suggests the units for it.

### Goal paths (P13)

| Goal | Units in order |
|---|---|
| Family talk | AP1, AP2, AP3 |
| Travel and daily errands | AP1, AP4, AP5, AP7 |
| Phone and messages | AP6, AP10 |
| Films and media | AP9, AP10, AP11 |
| All units | AP1 to AP12 in order |

### Defaults for the track

- **Speech strand.** A scene with audio, 6 to 12 lines. New words are met in the scene (P1, P11). The learner hears each line before seeing it.
- **Script strand.** Each line shows in script with the casual romanization (A8). Reading items (read a line, a sign or a message) need the Core script units that the unit lists. A learner on the speech path can use the romanization instead (A10).
- **Quiz types.** Listening, recognition, recall (casual form accepted), matching, order. A "task check" asks the learner to choose the right sentence for the scene (for example, the polite request, not the casual one).
- **Principles.** P1, P3, P7, P8, P11, P12, P13.
- **Typing.** No typing quizzes in this track. Typing belongs to the Digital-writing track.

### Units

#### Unit AP1. More everyday verbs

- **Lessons.** About 11 lessons (27 VRB rows plus the 6 second-pass verbs make 33 items, 3 new items for each lesson, T1).
- **Needs first.** Core units 11 to 15 (verbs in the present, past and future).
- **Goals.**
  - Use the 27 VRB rows that have no Core unit.
  - These rows are VRB-08, 10, 13, 14, 17 to 34, and 36 to 40.
  - Use each verb in a short sentence, in the pattern of unit 15.
- **Content.** Small substitution drills (P10) with a verb group in each lesson: movement, daily routine, speech and thought, work and study (our grouping, a proposal). A short scene for each group. The second-pass verbs (6) fit here.
- **Needs speaker.** The list rows are citation forms. The speaker gives the spoken forms and the common conjugations of each verb (the same job as S8 and S9). We do not publish endings.
- **Assumptions.** A12, T1, T5.

#### Unit AP2. Talking about relatives

- **Lessons.** About 5 lessons (10 kin and in-law terms FAM-23 to FAM-32, plus the 3 second-pass family words).
- **Needs first.** Core unit 8.
- **Goals.**
  - Say who is who in a family: "this is my mother's brother".
  - Use the right term for the speaker's gender, the relative's age and the side (maternal or paternal, blood or marriage).
  - Know the cross-cousin and in-law terms.
- **Content.** Terms are shown as kin paths (`M.B`, `F.eB`, `W.yZ`), as [specs/kinship.md](specs/kinship.md) defines. The scene is a family meeting where one person introduces others. A culture note on respect and address (P12).
- **Needs speaker.** Every term, its condition (speaker gender, relative age, side) and the Telangana and Andhra differences. The kinship questions in kinship.md are the source of the questions.
- **Assumptions.** A7, T5.

#### Unit AP3. Guests, food and manners

- **Lessons.** About 6 lessons.
- **Needs first.** Core units 6, 12 and 13.
- **Goals.**
  - Welcome a guest and offer food and drink.
  - Accept and refuse an offer politely.
  - Ask for more, and say "enough".
- **Content.** The 6 second-pass food words. FOO-12 and FOO-27 are taught in Core units 10 and 12. This unit revisits them only for their regional forms. Scene: guests at a family meal. Culture notes: how people press a guest to eat, and the usual replies.
- **Needs speaker.** The polite refusal forms. The regional food words (Krishna District, Telangana, Rayalaseema). Which polite phrases are old-fashioned.
- **Assumptions.** A7, T5.

#### Unit AP4. Shopping and bargaining

- **Lessons.** About 6 lessons.
- **Needs first.** Core units 7 and 16.
- **Goals.**
  - Ask for an item, ask a price and say "too much".
  - Bargain in a market and say a counter price.
  - Count change.
- **Content.** Scene: a vegetable market, then a small shop. Words for weight and amount are not in the core list. A collector bead adds them. Culture note: when bargaining is normal.
- **Needs speaker.** Bargaining phrases and their register. Spoken price forms (the open core-list questions on 200 to 900 and on 90 must close first).
- **Assumptions.** A6, A7, T5.

#### Unit AP5. Getting around

- **Lessons.** About 7 lessons.
- **Needs first.** Core units 4, 14 and 15.
- **Goals.**
  - Ask the way and understand a short answer.
  - Name the main ways to travel and buy a ticket.
  - Say "left", "right", "straight", "near" and "far".
- **Content.** Scene: asking a stranger for the bus stand, then buying a ticket. Direction, transport and place words are not in the core list. A collector bead adds them. Reading items: a bus board and a shop sign (original text, T4).
- **Needs speaker.** All new words. Local words for transport and public places differ by region.
- **Assumptions.** A7, T4, T5.

#### Unit AP6. Phone calls

- **Lessons.** About 4 lessons.
- **Needs first.** Core units 13 and 14.
- **Goals.**
  - Answer a call and say who you are.
  - Ask for someone, take a message and say "I will call back".
  - Fix a time to meet.
- **Content.** Scene: a call to a relative, then a call to a shop. Culture note: the usual way to start and end a call. The second-pass greeting items fit here (we propose; a later bead places them).
- **Needs speaker.** The phone greetings that people really say today. We have no source for them.
- **Assumptions.** A7, T5.

#### Unit AP7. Health and the doctor

- **Lessons.** About 6 lessons.
- **Needs first.** Core units 9 and 15.
- **Goals.**
  - Say what hurts and for how long.
  - Understand simple advice from a doctor or a chemist.
  - Ask for help in an emergency.
- **Content.** The 7 second-pass body words. Scene: a visit to a clinic. Reading item: a medicine label (original text, T4). A fixed safety note: this track teaches language. It is not medical advice.
- **Needs speaker.** Words for common illnesses and symptoms, and which are loan words.
- **Assumptions.** A7, T5.

#### Unit AP8. Weather, colours, size and dates

- **Lessons.** 11 or more lessons. WRD-29 to WRD-40 (12 items), the 14 second-pass other words and the 7 days of the week make 33 items, which is 11 lessons (3 new items for each lesson, T1). The months add more.
- **Needs first.** Core units 5 and 14.
- **Goals.**
  - Describe weather, colour and size.
  - Say the days of the week and the months.
  - Say a date.
- **Content.** Short scenes: small talk about the weather, choosing a colour. The numbers lakh and crore and the ordinals are in AD11.
- **Needs speaker.** Colour and size words that have several common forms. Spoken date forms. The month names in daily use.
- **Assumptions.** A7, T5.

#### Unit AP9. Film talk

- **Lessons.** About 6 lessons.
- **Needs first.** Core units 15 and 17.
- **Goals.**
  - Understand common film-style lines: surprise, anger, teasing, love, thanks.
  - Know which words are casual, rude or slang, and when they are safe to say.
  - Talk about a film: "I liked it", "it was boring", "let us go".
- **Content.** Original scenes in the style of a film (T4). We do not copy dialogue from any film. Each slang or casual form shows its register and a safer neutral form (P1). Culture note: how films shape everyday speech.
- **Needs speaker.** All of it. The speaker lists the words and phrases that films use and that learners should know, with register. We cannot check slang from a source. The speaker marks which forms are rude.
- **Assumptions.** A7, T4, T5.

#### Unit AP10. Messages and social media

- **Lessons.** About 6 lessons.
- **Needs first.** Core unit 17. Digital-writing units DW7 and DW8 help but are not required.
- **Goals.**
  - Read short messages and posts, in script and in Roman letters.
  - Know common short forms and the English words people mix in.
  - Choose a suitable reply to a message.
- **Content.** Original messages (T4), in script, in casual romanization and mixed. They use the register of a family chat. Culture note: mixing English and Telugu in text.
- **Needs speaker.** Which short forms and abbreviations are common. How people really spell in messages. We have no corpus of real messages.
- **Assumptions.** A8, T4, T5.

#### Unit AP11. Regional speech

- **Lessons.** About 4 lessons.
- **Needs first.** Core units 12 and 15. Units AP2 and AP3 help.
- **Goals.**
  - Understand common differences between coastal Andhra, Rayalaseema and Telangana speech.
  - Know a few words that differ by region, and not mix them up.
- **Content.** The same short scene told in each region's speech (original text). Each difference shows the form, the region and the register.
- **Needs speaker.** All of it. The speaker's speech is Krishna District (A7). We need a second speaker for Telangana, and one for Rayalaseema (H12). Without them the unit waits, or it ships with the label "one speaker only".
- **Assumptions.** A7, T5.

#### Unit AP12. Applied check

- **Lessons.** 3 lessons, no new items.
- **Needs first.** Core unit 17 and the units of the learner's goal path.
- **Goals.**
  - Finish one task scene from the goal path with no help.
  - See the result for each measured skill (listening and reading). Speaking is "practised" only (P14).
- **Content.** A mixed review quiz with due items and one new scene built from known words.
- **Needs speaker.** The speaker verifies the Telugu text of the new scene and of the check items (T5).
- **Assumptions.** A15, T1.

## 12. Advanced track: grammar depth

The Advanced track explains how Telugu works. Each unit follows P4: the learner meets 3 to 5 examples first, then sees the rule. Rules are in plain English. The examples come from words the learner already knows. The track teaches the spoken form and notes the written form (P1, T3).

### Defaults for the track

- **Content rule.** Every rule has a small drill (P10) and a real sentence from an Applied scene.
- **Grammar terms.** Plain English first. Telugu grammar terms appear only if the speaker says learners need them (S14).
- **Quiz types.** Recognition, recall (casual form accepted), order, matching, and substitution drills. No typing quizzes (they belong to the Digital-writing track).
- **Principles.** P1, P4, P7, P8, P10.
- **Needs speaker (all units).** Every ending, case form and sentence pattern in this track. The linguist writes the goals and the order. The speaker supplies the forms and checks the rule text (T5). Each unit below names its special questions.

### Units

#### Unit AD1. Nouns: number and noun classes

- **Lessons.** About 4 lessons.
- **Needs first.** Core units 5, 8 and 15.
- **Goals.** Make the plural of common nouns. Know how Telugu groups nouns (men, and everything else) and how the verb follows. Use the plural of people and of things.
- **Needs speaker.** The plural forms, the exceptions and the colloquial short forms. A check that the grouping rule is stated correctly.

#### Unit AD2. Case endings and postpositions

- **Lessons.** About 8 lessons.
- **Needs first.** Core units 5, 8 and 15. AD1 helps.
- **Goals.** Say "to", "from", "in", "with", "of" and "for". Use the oblique stem before an ending. Use the vocative.
- **Needs speaker.** All case forms, the oblique stems and the colloquial forms. Telangana and Andhra differences, if any.

#### Unit AD3. Pronouns and demonstratives

- **Lessons.** About 5 lessons.
- **Needs first.** Core units 4 and 5.
- **Goals.** Use every pronoun as subject and as object. Tell "we" with the listener (మనం) from "we" without the listener (మేము). Use "this" and "that" for near and far, and for people and things.
- **Needs speaker.** The oblique and dative forms of each pronoun and the spoken short forms.

#### Unit AD4. Verbs in depth: tense, aspect and negation

- **Lessons.** About 10 lessons.
- **Needs first.** Core unit 15. AP1 helps.
- **Goals.** Use the present, past, future and the habitual form. Say "I am doing" and "I have done". Make negative statements for each. Use the common conjugation types.
- **Needs speaker.** The conjugation table for each verb type and person (the table in S9 only starts this). Which forms are colloquial, neutral or formal.

#### Unit AD5. Requests, commands and politeness levels

- **Lessons.** About 5 lessons.
- **Needs first.** Core unit 13. AD4 helps.
- **Goals.** Give a command, a polite request and a "do not" form. Choose the form for a friend, an elder and a stranger. Use address words (ఏమండీ, అండి, గారు) with the verb form.
- **Needs speaker.** The politeness levels of the verb, with register, and the usual learner mistakes.

#### Unit AD6. Having, needing and being able

- **Lessons.** About 6 lessons.
- **Needs first.** Core units 6 and 15.
- **Goals.** Say "I have", "I need", "I want", "I can", "I may" and "I must". Know why the person who has or needs a thing takes an ending in Telugu (the pattern in నాకు కావాలి).
- **Needs speaker.** The patterns for ability, permission and obligation, with spoken forms.

#### Unit AD7. Questions, answers and emphasis

- **Lessons.** About 5 lessons.
- **Needs first.** Core unit 4. AD4 helps.
- **Goals.** Make yes-or-no questions. Use question words in sentences. Answer "yes" and "no" the way people do. Use emphasis and tag questions.
- **Needs speaker.** The question particle forms, the emphasis words and the tag forms.

#### Unit AD8. Adjectives, adverbs and comparing

- **Lessons.** About 5 lessons.
- **Needs first.** Core unit 12. AP8 helps.
- **Goals.** Place an adjective before the noun. Make adverbs. Compare two things ("bigger than") and say "the biggest".
- **Needs speaker.** The adjective forms before nouns, the comparison patterns and the spoken forms.

#### Unit AD9. Joining sentences

- **Lessons.** About 9 lessons.
- **Needs first.** Core unit 15. AD4 and AD6 help.
- **Goals.** Join two actions in one sentence ("I went and saw"). Say "if", "when", "because", "although" and "so that". Use a verb as an adjective ("the book that I read").
- **Needs speaker.** The forms of the joining verb, the conditional and the relative participle, and the usual spoken shortenings.

#### Unit AD10. Building words and joining sounds

- **Lessons.** About 6 lessons.
- **Needs first.** Core unit 11. AD2 helps.
- **Goals.** Know the common suffixes (for example the ending that makes "person who does"). Join words in compounds. Read common vowel joins (sandhi) in writing. Tell native words from Sanskrit and English words.
- **Needs speaker.** The suffix list, the sandhi cases that matter to a learner and the spelling effects. We do not know which cases learners meet most.

#### Unit AD11. Numbers, dates and time in detail

- **Lessons.** About 5 lessons.
- **Needs first.** Core units 14 and 16. AP8 helps.
- **Goals.** Use numbers with nouns. Say ordinals, lakh and crore. Say a full date and a clock time. Read a short schedule.
- **Needs speaker.** The second-pass numbers (lakh, crore, ordinals), their spoken and written forms, and whether Telugu digits appear in real schedules (A6).

#### Unit AD12. Spoken Telugu and written Telugu

- **Lessons.** About 6 lessons.
- **Needs first.** Core unit 17. AD9 helps.
- **Goals.** Know the main differences between everyday speech and formal or literary writing. Read a formal notice or a news headline. Recognise old-fashioned forms and know not to use them in speech.
- **Needs speaker.** The list of differences with register marks. A text sample that we may use under the licence rule (T4). The names of the registers in common use.

#### Unit AD13. Advanced check

- **Lessons.** 3 lessons, no new items.
- **Needs first.** Core unit 17 and the Advanced units the learner chose.
- **Goals.** Review the rules with mixed drills. See the result for each measured skill (P14).
- **Needs speaker.** The speaker verifies the Telugu text of the mixed drills (T5).
- **Assumptions.** A15, T1.

## 13. Digital-writing track: the keyboard and typing in script

The Digital-writing track teaches the learner to write Telugu on a screen. It has two parts. Part A (DW1 to DW6) teaches typing in script with the on-screen keyboard. Part B (DW7 to DW10) teaches the Roman-letter spellings that people type every day. It also shows how the app uses them. Part B has no typed Roman-letter answers: it uses reading, recognition and matching items.

The on-screen keyboard stays in scope (human decision on bead OtherTongue-6l7.22). The speaker said that most people type Telugu in Roman letters today. So the track teaches both, and it says so to the learner (P1, P5).

### Rules from keyboard.md that the track follows

| Rule | Source | What it means for the track |
|---|---|---|
| Typing quizzes require script. | keyboard.md section 6.4, rule 2, and Q2 | Each typing quiz sets `allowRomanized` to false. A Roman-letter answer gets `wrong-script`, and the quiz tells the learner to use Telugu script. |
| Core recall quizzes allow casual romanization. | Section 6.4 and Q2 | This track does not change the Core rule. Part B has no typed Roman answers. It uses reading, recognition and matching items. |
| A mix of Telugu and Latin letters is `wrong`. | Section 6.4, rule 6 | Typing quizzes tell the learner that mixed input is wrong. |
| The panel has two pages (vowels and consonants), a sign row and a bottom row. | design/keyboard/README.md and section 3.3 | Lessons name keys by function and glyph. They give no key position, because polish and the device checks (KB-0, KB-14) can change the layout. |
| The sign row shows after a consonant or a virama. A sign key sends the independent vowel, and the composer turns it into a sign. | keyboard.md sections 3.3, 3.4 and 7.1 item 7, and Q17 | DW2 teaches this: the learner presses a sign key after a consonant. |
| One backspace removes one code point and undoes one key press. | design/keyboard/README.md | DW1 teaches backspace. |
| The virama key joins consonants. ZWNJ and ZWJ keys exist. The compare removes ZWNJ and ZWJ, so a word with a visible virama and the same word as a conjunct count as the same answer. | Section 6.1, step 2, and Q-N5 | DW4 teaches the virama key. It does not ask the learner to type ZWNJ or ZWJ. |
| A near answer (one akshara wrong, 3 or more aksharas) counts as wrong. The UI shows the difference and says "almost". | Q3 | DW5 uses this feedback. |
| ASCII digits and Telugu digits compare as equal, unless a quiz sets `requireTeluguDigits`. The Telugu digits page is not in v1. | Q16 and section 2 | No typing item asks for Telugu digits in v1. Digit recognition stays in Core (A6). |
| The letters ఌ ౡ ౘ ౙ ౚ ఀ are not on the keys. ఱ is not taught. ఁ is not taught. | Q-N1 and Q-N4 | No typing item uses these letters. ఱ and ఁ are on the keys (README), but the track does not teach them. |
| The sign ృ is open (Q-N6). | Q-N6 | No typing item needs ృ until the speaker answers. |
| Modes: `auto` shows the panel, `system` uses the OS keyboard. A per-field toggle switches for the current focus. | Section 5.1 | DW1 and DW6 teach both. |
| The compare normalizes text, so a decomposed ై typed on an OS keyboard matches. | keyboard.md section 6.3, item 8 | DW6 says that either keyboard gives the same result. |

The keyboard spec is "Proposed" and its device checks are open (keyboard.md section 14). If a check changes the keyboard, the track text changes with it.

### Defaults for the track

- **Typing items.** The learner types a word or a short sentence in script. The prompt is audio, English or a picture. A prompt in Roman letters is not used in a typing quiz (the learner could copy it).
- **Letters.** Each typing item uses only letters taught in the Core units that the learner has finished (T7). The letter budget in section 3 gives the order.
- **Quiz types.** Typing (script only), listening (type what you hear), recognition (pick the right spelling), matching, order. Part B adds reading, recognition and matching items for Roman-letter spellings. It has no typed Roman answers.
- **Principles.** P1, P4, P5, P6, P7, P8, P10, P14.
- **Skill report.** Typing practice counts as writing practice. The report shows the count of items done and the share typed correct. It gives no level (P14).

### Part A. Typing in script

#### Unit DW1. Meet the keyboard

- **Lessons.** About 3 lessons.
- **Needs first.** Core unit 3 (vowel letters) and unit 4 (the first 8 consonants).
- **Goals.**
  - Open and hide the panel, and switch between the vowels page and the consonants page.
  - Type a vowel letter and a consonant.
  - Use backspace and space.
  - Know the two modes (the panel and the OS keyboard) and the toggle.
- **Content.** Type the vowel letters and the 8 consonants of unit 4. Type తల, the first word that Core reads in script. A first typing quiz in script.
- **Needs speaker.** The speaker verifies the Telugu text (T5): the letters, the 8 consonants and the word తల. The English and Telugu names of the keys (for example పొల్లు for the virama) are open: keyboard.md Q-N2. Whether the key order matches the order learners know (వర్ణమాల) is open: Q-N3.
- **Assumptions.** T6, T7.

#### Unit DW2. Vowel signs on the keyboard

- **Lessons.** About 5 lessons.
- **Needs first.** Core units 5 and 6 (vowel signs, 21 consonants). DW1 helps.
- **Goals.**
  - Type a consonant, then a sign, with the sign row.
  - Know that the sign row hides after a sign and when no consonant is before the caret.
  - Start a word with a vowel after a space, with a key from the vowels page.
  - Type words of units 5 and 6 that have no doubled consonant, for example గది, తలుపు, పాలు, కాఫీ. The spelling of కాఫీ is open until the word-list bead rechecks it (section 3). Do not use it as a model answer before that.
- **Content.** Typing items from the reading plan (section 3). Spelling traps are short and long vowels (ి and ీ), and ొ and ో.
- **Needs speaker.** The vowel-length pairs of S7. Which spelling traps matter most. Which words of units 5 and 6 start with a vowel and are natural examples for the goal "Start a word with a vowel after a space" (S21).
- **Assumptions.** T7.

#### Unit DW3. Anusvara and doubling

- **Lessons.** About 4 lessons.
- **Needs first.** Core units 5 to 8. DW2 helps.
- **Goals.**
  - Type ం (anusvara) in a word (for example మంచం).
  - Type a doubled consonant with the virama key (for example అమ్మ, ఉప్పు).
  - Know that ః is on the keys but is not taught in Core.
- **Content.** Words from units 5 to 8: అమ్మ, నాన్న, అక్క, అన్న, ఇల్లు, ఉప్పు, నెయ్యి, మజ్జిగ, మంచం, భోజనం.
- **Needs speaker.** Whether learners need ః for typing (S13). No word that Core reads in script has ః (unit 9 note).
- **Assumptions.** A5, T7.

#### Unit DW4. Conjuncts and the virama key

- **Lessons.** About 6 lessons.
- **Needs first.** Core units 10 and 11. DW3 helps.
- **Goals.**
  - Type a stacked conjunct with the virama key (for example స్వాగతం, క్షమించండి, స్నేహితుడు).
  - Type a word with a visible virama, as in loan words (for example ఫ్రెండ్, టీచర్).
  - Know that a word with a visible virama and the same word as a conjunct both count as right.
- **Content.** The conjunct words of the reading plan for units 10 and 11. The learner does not type ZWNJ or ZWJ. The app removes them when it compares (Q-N5).
- **Needs speaker.** The list of conjuncts worth drilling. Whether the learner should see ZWNJ and ZWJ at all (Q-N5 says both word forms are common).
- **Assumptions.** A4, T7.

#### Unit DW5. Spelling by ear

- **Lessons.** About 6 lessons.
- **Needs first.** Core units 5 to 13. DW2 to DW4 help.
- **Goals.**
  - Type a word or a short sentence that you hear.
  - Find and fix the common script typos: short and long vowels, ొ and ో, aspirated and unaspirated consonants, doubled consonants and a missing final vowel.
  - Read the "almost" feedback and fix the difference.
- **Content.** Dictation items from the Core speech strands. Each wrong answer shows the akshara difference (Q3). A near answer counts as wrong for spaced review.
- **Needs speaker.** The most common learner errors, and which spellings people confuse in real writing.
- **Assumptions.** T6, T7.

#### Unit DW6. Your own phone keyboard

- **Lessons.** About 2 lessons.
- **Needs first.** Core unit 4. DW1 helps. The learner needs a Telugu keyboard on the device to practise, and the lessons say so.
- **Goals.**
  - Know when to use the app keyboard and when to use the OS keyboard (the `system` mode).
  - Add a Telugu keyboard to a phone or a computer.
  - Type a word with the OS keyboard and see that the app accepts it.
- **Content.** Short, plain steps for the main systems. The steps depend on the OS version and the phone maker, and we have not checked them. We link to the maker's own help pages and do not copy steps. The app matches text from both keyboards (keyboard.md section 6.3, item 8).
- **Needs speaker.** Which OS Telugu keyboards people use, and their names. We have no source.
- **Assumptions.** T5.

### Part B. Roman letters and search

#### Unit DW7. How people type Telugu in Roman letters

- **Lessons.** About 4 lessons.
- **Needs first.** Core unit 4 (the first consonants). Unit 5 helps (long and short vowels).
- **Goals.**
  - Know that one Telugu word has several Roman spellings.
  - Know the common patterns: `th` for త, `dh` for ద, double letters that people often leave out, `aa` or `a` for ా, `ee` or `i` for ీ.
  - Read a word in casual spelling and find its script form.
- **Content.** The unit table in romanization.md section 4.3 is the source. Each lesson has 6 to 8 words, each shown in script, in the main casual form and in the other listed forms. The app accepts only the listed forms (design A, romanization.md section 4.5). The lessons say this.
- **Needs speaker.** Which casual spellings people really type. The speaker gave the first examples (`th` and `dh`, optional double letters). The full list for each word is a content job (romanization.md section 5). It is open for the speaker (S11). The content bead of this unit asks S11.
- **Assumptions.** A8, T5.

#### Unit DW8. Reading and choosing in casual spelling

- **Lessons.** About 4 lessons.
- **Needs first.** Core unit 11 (short sentences). DW7 is needed.
- **Goals.**
  - Read a short message in casual spelling and in script.
  - Know when two spellings are the same word.
  - Know when one spelling can mean two words (for example `padam` can be పదం or పాదం). This is a reading and recognition item.
  - Read the ISO 15919 form that a dictionary or a textbook shows.
- **Content.** Original messages (T4). The true collision of `padam` (పదం or పాదం) is the example, as in romanization.md section 4.1. The learner reads it and picks the meaning from the sentence. Part B has no typed Roman answers, so the quiz ambiguity hint (keyboard.md section 6.4, rule 8) does not apply here. The app shows ISO 15919 on request (keyboard.md section 6.4, rule 7).
- **Needs speaker.** Which collisions matter in real messages. Whether learners should learn the ISO form at all (A8 says it is stored, not the main display).
- **Assumptions.** A8, T4.

#### Unit DW9. Finding words: search

- **Lessons.** About 2 lessons.
- **Needs first.** Core units 5 and 6. DW7 is needed. DW2 helps: search by casual spelling or by English needs no script typing. The dictionary (Phase 3) must exist.
- **Goals.**
  - Search the dictionary by script, by casual spelling and by English.
  - Fix a search that finds nothing: try another spelling.
- **Content.** Search tasks in the app. This unit depends on the dictionary feature, so we cannot finish it before that feature exists.
- **Needs speaker.** The speaker verifies the Telugu text of the search tasks (T5). A proposal is that search also finds some spellings that no list holds, for example `t` for `th` or one letter for a double letter ([romanization.md section 4.6](specs/romanization.md#46-matching-in-typed-answers-and-in-search)).
- **Assumptions.** T2.

#### Unit DW10. Write a short message, and the Digital-writing check

- **Lessons.** 3 lessons, no new items.
- **Needs first.** Core unit 13. DW5 and DW8 are needed.
- **Goals.**
  - Type a model message of 2 or 3 sentences in script with the on-screen keyboard. The learner hears it (dictation) or copies it from the screen.
  - Choose a good reply to a message in casual spelling.
  - See the result: the count of typing items done and the share typed correct (P14).
- **Content.** Typing items in script. Each message is a model that we write. It uses only words from earlier units. The learner does not write a free message. A free message cannot be scored as right or wrong. The typing check takes script only (T6; keyboard.md section 6.4, rule 2, and Q2).
- **Needs speaker.** The speaker verifies the Telugu text and checks that the model messages sound natural, not like a textbook (T5).
- **Assumptions.** A15, T6.

## 14. Which Core units each track needs first

This table is the only list of prerequisites. The "Needs first" line of each unit repeats it. A unit in column 3 marked "needed" cannot be done without the content of that unit. This is a content dependency only. The app still only suggests it and does not block a learner (T2, A10). Other units in column 3 only help.

| Unit | Core units needed first | Other units that help (or are needed, when marked) |
|---|---|---|
| AP1 More everyday verbs | 11 to 15 | None |
| AP2 Relatives | 8 | None |
| AP3 Guests and food | 6, 12, 13 | None |
| AP4 Shopping | 7, 16 | None |
| AP5 Getting around | 4, 14, 15 | None |
| AP6 Phone calls | 13, 14 | None |
| AP7 Health | 9, 15 | None |
| AP8 Weather, colours, dates | 5, 14 | None |
| AP9 Film talk | 15, 17 | None |
| AP10 Messages and social media | 17 | DW7, DW8 |
| AP11 Regional speech | 12, 15 | AP2, AP3 |
| AP12 Applied check | 17 | Units of the chosen goal |
| AD1 Nouns | 5, 8, 15 | None |
| AD2 Case endings | 5, 8, 15 | AD1 |
| AD3 Pronouns | 4, 5 | None |
| AD4 Verbs in depth | 15 | AP1 |
| AD5 Requests and politeness | 13 | AD4 |
| AD6 Having, needing, being able | 6, 15 | None |
| AD7 Questions | 4 | AD4 |
| AD8 Adjectives, comparing | 12 | AP8 |
| AD9 Joining sentences | 15 | AD4, AD6 |
| AD10 Word building | 11 | AD2 |
| AD11 Numbers, dates, time | 14, 16 | AP8 |
| AD12 Spoken and written Telugu | 17 | AD9 |
| AD13 Advanced check | 17 | The Advanced units chosen |
| DW1 Meet the keyboard | 3, 4 | None |
| DW2 Vowel signs | 5, 6 | DW1 |
| DW3 Anusvara, doubling | 5 to 8 | DW2 |
| DW4 Conjuncts | 10, 11 | DW3 |
| DW5 Spelling by ear | 5 to 13 | DW2 to DW4 |
| DW6 Your own phone keyboard | 4 | DW1 helps |
| DW7 Roman-letter spellings | 4 | Unit 5 |
| DW8 Reading casual spelling | 11 | DW7 needed |
| DW9 Search | 5, 6 | DW7 needed. DW2 helps |
| DW10 Message and check | 13 | DW5 and DW8 needed |

The Digital-writing track agrees with [specs/keyboard.md](specs/keyboard.md) on these points.

- Typing quizzes take script only (6.4, Q2).
- The sign and virama keys (3.4).
- The joiner rule (6.1, Q-N5).
- "Near is wrong" (Q3).
- Digit equality (Q16), with no Telugu digit typing in v1 (keyboard.md section 2).
- No rare letters on the keys (Q-N1).

## 15. Where the Core gaps go

The Part 1 gaps (section 7) have these homes.

| Gap in section 7 | Unit |
|---|---|
| 27 VRB rows with no unit (VRB-08, 10, 13, 14, 17 to 34, 36 to 40) | AP1 |
| WRD-29 to WRD-40 (colours, size, weather) | AP8 |
| FAM-23 to FAM-32 (kin and in-law terms) | AP2 teaches them in full. Core unit 8 keeps only a culture note. |
| Second-pass body words (7) | AP7 |
| Second-pass family words (3) | AP2 |
| Second-pass food words (6) | AP3 |
| Second-pass greeting items (6) and 1 phrase | AP6 (greeting items) and AP3 (polite refusals only, if the speaker agrees). This is a proposal. A later bead places them. |
| Second-pass verbs (6) | AP1 |
| Second-pass other words (14) and the days of the week | AP8 |
| Numbers lakh and crore, and ordinals | AD11 |

Some content has no list yet. This is direction words, transport words, shop words, phone phrases, illness words, film words and message short forms. A collector bead makes these lists. This bead does not make them.

## 16. Links to pedagogy principles

| Principle | Where the new tracks apply it |
|---|---|
| P1. Speech people use today | AP9, AP10, AP11, AD12 and DW7 teach what people say and type. Units that teach speech forms mark the register (T3). |
| P3. Applied track | Section 11. Each unit has a scene and a task. |
| P4. Rule after 3 to 5 examples | Section 12. Each Advanced unit. |
| P5. Digital-writing track | Section 13. |
| P6. Four skills are separate | AP12, AD13 and DW10 show the measured skills. Writing is measured only by typing quizzes in script. |
| P7, P8. Retrieval and spaced review | Every unit. |
| P10. Drills in small amounts | AP1, AD1 to AD9, DW2 to DW5. |
| P12. Culture is part of the lesson | AP2, AP3, AP4, AP6, AP9, AP10, AP11. |
| P13. Goals by task | Goal paths in section 11. |
| P14. Claim only what we measure | AP12, AD13, DW10. No levels. |
| P15. Record what we could not verify | Section 17 and the "Needs speaker" line in each unit. |

## 17. Open questions for the new tracks

### For the human

Earlier drafts had H10, H13 and H14. They are withdrawn, and the numbers are not reused. H10 is not needed, because Part B has no typed Roman answers. H13 is a note for the ux-designer (below). H14 is replaced by the release note below.

| # | Question | Our recommendation | Answer |
|---|---|---|---|
| H11 | T4: units AP9 and AP10 use original text only. May we also use real film clips, songs or posts if a licence allows it? | Original text only, until the human checks a licence for each item. | |
| H12 | AP11 needs speakers from Telangana and Rayalaseema. Is a second speaker available? If not, does the unit ship as "one speaker only", or wait? | Wait. Ship the other units first. | |
| H15 | Candidates to cut from v1: DW6 (your own phone keyboard), DW9 (search), AP11 (regional speech, needs a second speaker, H12), and the goal "Read the ISO 15919 form" in DW8. Do we cut any of them, or keep all? | Keep all for now. Decide at gate G1 with the total speaker cost. | |

**Release order.** Release order is a question for the pm and gate G1. This file does not set it. These units need only Core units up to 9 (section 14): DW1, DW2, DW3, DW6, DW7, AP2, AD3 and AD7. DW9 also needs only Core units 5 and 6, but it must wait for the dictionary (Phase 3). All other units need later Core units (section 14).

**Note for the ux-designer (was H13).** T2 says prerequisites are suggestions only. The ux-designer decides whether the app also shows a short note to a learner who starts a unit without them. Our proposal is a short note and no block.

### For the speaker: review sheet of OtherTongue-i3w.31

These three questions go to the review sheet. Together with S1 to S6 and S8 of section 9 they make 10 questions. The sheet has 13 questions: these 10, and 3 new questions about order and topics (B31-01 to B31-03). The required rows take about 20 minutes. Rows B31-02, B31-03 and B31-05 are "if you have time", and all rows take up to 30 minutes. S7 (5 to 8 word pairs), S9 (a verb table) and S10 (nine list questions) are word lists and forms, and they add about 20 minutes. They moved to the content beads of units 5, 15 and the core list.

| # | Question | Current value | Our proposal | Answer |
|---|---|---|---|---|
| S12 | Do you type Telugu in script on a phone? Which keyboard do you use, and what is its name? | Unknown (Q-N2) | The speaker answers | |
| S13 | Is ః needed in everyday words for typing? | Not taught | Recognition only | |
| S14 | Which Telugu grammar terms (if any) do learners need for the rules in AD1 to AD12? | Plain English only | The speaker answers | |

### For the speaker: for the content bead of each unit, not OtherTongue-i3w.31

These questions collect word lists and forms. They are not outline review. The content bead of each unit asks them.

| # | Unit | Question | Current value | Our proposal |
|---|---|---|---|---|
| S11 | DW7 | Which casual spellings do people really type for the first 20 words? (th for త, dh for ద, optional double letters, and others.) | The rules in romanization.md section 4.3 | The speaker marks the common forms |
| S15 | AD1 to AD10 | Give the forms: plurals, case endings, verb tables and politeness levels. | None published (T5) | The speaker supplies them |
| S16 | AP9 | Which film words and phrases should learners know, and which are rude or slang? | None | The speaker lists 15 to 20 |
| S17 | AP10 | Which short forms and abbreviations are common in messages? | None | The speaker lists them |
| S18 | AP11 | Which words differ between Krishna District speech and other regions? | A7 only | The speaker lists the ones that matter, and names a Telangana speaker if possible (H12) |
| S19 | AP3, AP6 | Which phone greetings and polite refusals do people say today? | None | The speaker lists them |
| S20 | AP4, AP5, AP7 | Which new words do these units need (market units, directions, transport, illness)? | None in the core list | The speaker lists 10 to 15 for each unit |
| S21 | DW2 | Which words of units 5 and 6 start with a vowel and are natural to type? We have no example that we are sure of. | None | The speaker gives 2 or 3 words |
