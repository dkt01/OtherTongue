# Curriculum outline

Status: draft by the linguist agent, 2026-12-06 (revised after panel run 1 and after the human's answers of 2026-12-06: unit 1 split into two units, lessons recounted so that a lesson with reviews fits in 15 minutes, romanization display rule). Bead: OtherTongue-i3w.29. Not approved. The speaker and the human review it later (beads i3w.31 to i3w.33, gate G1). Nothing here is `native-verified`.

This document has the Core track. Bead OtherTongue-i3w.30 adds the Applied, Advanced and Digital-writing tracks to this file.

## 1. Inputs and decisions

| Input | What it gives |
|---|---|
| [pedagogy.md](pedagogy.md) sections 8 and 9 | The 15 design principles. This outline cites them as P1 to P15 (the numbered list in section 9). |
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
| A8 | Script input in units 10 to 17, and the romanization that learners see. Human decisions, 2026-12-06 (H2, H6, H8). (1) Recall quizzes accept romanized answers for the whole Core track. Script is tested by recognition, matching and order, not by typing. The typing preview stays optional (unit 13). (2) Design A (bead OtherTongue-mny, closed for the design choice; the pool question stays open in mny): the app accepts any listed romanization. (3) The main form that learners see is the casual messaging romanization. It is not ISO 15919 with bars over the long vowels. ISO 15919 stays the stored canonical form and is not the default display. When the learner types another listed form, the app shows the other forms. The spec changes are in bead OtherTongue-aev: [specs/romanization.md](specs/romanization.md) section 4.5 and [specs/keyboard.md](specs/keyboard.md) section 6.4. In this outline, "romanization" shown to learners means the casual form. | Human |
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
6. **Register is marked on every item (P1).** Where the textbook form and the spoken form differ, the unit teaches the spoken form and notes the other (for example అమ్మ and తల్లి).
7. **Fonts.** Plan Phase 3 asks for font variety in script lessons. Units 5, 9 and 17 show the same word in at least two fonts. We did not choose the fonts.

### Letter budget (units 3 to 10)

This is a proposal (A3, A4). It orders letters by the words of each unit. It does not follow the chart order. Every consonant is taught in a unit that has a word that uses it, with two exceptions. ణ has no core-list word. త, ల and ప are taught in unit 4 with తల (BOD-01, a unit 9 word, read early) and are used in unit 5 words (తలుపు, ఇల్లు). The cap is 8 consonants for each unit. Vowel letters and signs are counted separately. There are 34 consonants. We teach 28 and show 6 for recognition only (ఘ ఝ ఠ ఢ ఙ ఞ). ఋ, ౠ and ృ are recognition only.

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

For each unit: the words read in script, and the words shown as audio plus romanization only. The linguist checked each word letter by letter against the letter budget. A word is read in script only if all its consonants are taught, it has no true conjunct (a doubled consonant is allowed from unit 5), and it has no visible virama. The lists below are the unit's own speech words and the words of earlier units. They are not complete lists of all words that become readable.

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
| Typing | Type a Telugu answer with the on-screen keyboard. | Only a preview in units 13 and 17. Full typing practice belongs to the Digital-writing track. |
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
- **Script strand.** The independent vowel letters అ ఆ ఇ ఈ ఉ ఊ ఎ ఏ ఒ ఓ ఐ ఔ. An independent vowel letter stands at the start of a word. After a consonant the learner meets the sign instead (unit 5). So this unit gives listening and recognition of vowels at the start of words. Learners see the casual form of the long vowels. ISO 15919 stores them as `ē` and `ō` (romanization.md section 2.2). Pairs that differ by vowel length wait for unit 5, when the signs make them readable.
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
- **Script strand.** Each new letter is taught in a word of this unit: ళ in నీళ్ళు, జ in మజ్జిగ, య in నెయ్యి, ట in టీ, ఫ in కాఫీ, శ in దోశ, భ in భోజనం, స in మాంసం. ళ and ల get a listening contrast drill. ఱ is not taught. Show the casual spellings from romanization.md.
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
- **Speech strand.** Close kin from the FAM topic (the seed kin words were met in unit 3): FAM-01 to FAM-15, FAM-17, FAM-19, FAM-21, FAM-22 and FAM-33 to FAM-35 (family, relatives, sibling). The app teaches kinship with kin paths (`M.B`, `F.eB`), as docs/specs/kinship.md defines. FAM-23 to FAM-32 (aunt, uncle, cross-cousin and in-law terms) appear as a short culture note only. The full table is in the family tree reference (Phase 4).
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
- **Script strand.** Conjunct forms, drawn from words the learner already says. Each word uses only letters from the letter budget. Words from earlier units: క్షమించండి (GRT-11), స్వాగతం (GRT-16), జాగ్రత్త (GRT-22), నమస్కారం (GRT-01), నమస్తే (GRT-02), ధన్యవాదాలు (GRT-08), శుభాకాంక్షలు (GRT-23, read ahead from unit 13), అర్థమైంది (PHR-06, teaches థ), పద్నాలుగు (NUM-02), తండ్రి (FAM-02), స్త్రీ (FAM-10), స్నేహితుడు (FAM-14), మాస్టారు (FAM-19), రక్తం (BOD-18). Words of this unit: ఇడ్లీ and బిర్యానీ. Teach the conjuncts in groups of similar shape. Do not teach every possible conjunct. The group list is our proposal, not a frequency count. Doubling and the anusvara are taught in unit 5. రాత్రి and సాయంత్రం are new words in unit 14, so they are not used here.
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
- **Script strand.** Reading whole sentences. The typing preview is optional. keyboard.md Q2 puts typing quizzes in the Digital-writing track.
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
- **Quiz types.** Recognition, recall (casual romanization accepted, A8), listening, typing (preview), order. The skill report shows what quizzes measure: listening and reading. Speaking and writing are not measured in the Core track. The report says "practised" for them, with counts of items done. Typing preview results are shown as a count, not as a level. Our recommendation. Add a self-report item type only if the human asks.
- **Principles.** P1, P5 (preview), P6, P7, P8, P14.
- **Assumptions.** A2, A8, A9. Unit 17 is the end of the track for gate G3. It does not state a proficiency level (P14).

## 7. Coverage of the core entry list

Every row of the 255 is placed below, or listed as a gap.

| Topic | Units | Rows and notes |
|---|---|---|
| GRT (24) | 1, 2, 13, 14 | GRT-01 to GRT-09 and the notes GRT-13 to GRT-15 in unit 1. GRT-11, GRT-12, GRT-16, GRT-19 to GRT-22 and GRT-24 in unit 2. GRT-10 and GRT-23 in unit 13. GRT-18 in unit 14. GRT-17 waits for the speaker. |
| PHR (33) | 1, 2, 3, 4, 6, 9, 12, 13, 14, 16 | PHR-01, 02 and 23 in unit 1. PHR-22, 24 and 25 in unit 2. PHR-03 to 09 in unit 3. PHR-11 to 17 in unit 4. PHR-20 and 21 in unit 6 (and 20 again in unit 16). PHR-18 in unit 9. PHR-27, 28, 30 in unit 12. PHR-26, 29, 31 to 33 in unit 13. PHR-19 in unit 14. PHR-10 in unit 16. |
| FAM (35) | 3, 8, 11 | Seed words in unit 3. FAM-01 to FAM-15, 17, 19, 21, 22, 33 to 35 in unit 8. FAM-16, 18, 20 (loans) in unit 11. FAM-23 to FAM-32 (kin and in-law terms) are a culture note in unit 8. The full table is in Phase 4. |
| NUM (31) | 7, 16 | NUM-01 to 07, 23 to 26, 29 to 31 in unit 7. NUM-08 to 22, 27, 28 in unit 16. |
| BOD (18) | 9 | BOD-01 to BOD-18. The seed adds 21 more words. |
| FOO (34) | 6, 10, 11, 12 | FOO-01 to 08, 17, 23, 32, 33, 34 in unit 6. FOO-09 to 16, 18 to 20 in unit 10. FOO-24 and 26 also in unit 11 as loans. FOO-21, 22, 24 to 31 in unit 12. |
| VRB (40) | 11, 12, 13, 15 | VRB-01 to 04 in unit 11. VRB-05, 06, 35 in unit 12. VRB-11, 12, 15, 16 in unit 13. A set of 9 in unit 15 (agreed, H4). 27 rows have no unit: VRB-08, 10, 13, 14, 17 to 34, and 36 to 40. |
| WRD (40) | 4, 5, 14, 15, 16 | WRD-01 to 12 in unit 4. WRD-13 to 16 in unit 5. WRD-17, 18, 21 to 28 in unit 14. WRD-20 in unit 15. WRD-19 in unit 16. WRD-29 to 40 have no unit (agreed: Applied track, H4). |

**Gaps.**

- Colours, size and weather words (WRD-29 to WRD-40) have no unit. They fit into units 5, 12 and 14 as extra vocabulary, or into the Applied track (question H4).
- 27 VRB rows have no unit: VRB-08, 10, 13, 14, 17 to 34, and 36 to 40 (see unit 15, question H4).
- The second-pass items of the core list have no unit. They are 7 body words, 3 family words, 6 food words, 6 greeting items, 1 phrase, 6 verbs, 14 other words plus the days of the week, and the numbers lakh, crore and ordinals. A later bead can place them.

## 8. Links to pedagogy principles

| Principle (pedagogy.md section 9) | Where the Core track applies it |
|---|---|
| P1. Speech people use today | Every speech strand. The spoken form is the target and the textbook form is a note. |
| P2. Core track: sounds, script, grammar | The whole track. |
| P3. Applied track: conversation | A short dialogue in most units. The Applied track continues them (bead i3w.30). |
| P4. Rule after 3 to 5 examples | Units 5, 10, 11, 15. |
| P5. Digital-writing track | The typing preview in units 13 and 17. The track itself is bead i3w.30. |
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

## 9. Open questions

### For the human (gate G1)

The human answered all of these in chat on 2026-12-06. All are closed. H1 and H3 still leave a later choice at gate G1, as the answers say.

| # | Question | Our recommendation | Answer |
|---|---|---|---|
| H1 | A2 and gate G3: the Core track has 132 lessons that we expect to take up to 15 minutes each, with reviews inside the 15 minutes (A15). That is about 26 weeks at 5 lessons each week, and about 44 weeks at 3 lessons each week. Gate G3 needs alpha users to finish the Core track. Do we keep the full track for G3, finish a first slice (units 1 to 9, 81 lessons, about 16 weeks at 5 lessons each week) first, or cut the track? | Keep the units. Define units 1 to 9 as a first slice. Decide the G3 scope at G1. | Human, 2026-12-06: agree. Keep the units, define the first slice, decide the G3 scope at G1. After the split of unit 1 (H3) the first slice is units 1 to 9. It has the same content as "units 1 to 8" before the split. |
| H2 | A8: how do learners answer script items in units 10 to 17? Typing is in the Digital-writing track. A per-unit `allowRomanized` needs a change to keyboard.md 6.4. | Keep romanized recall for the whole Core track. Test script with recognition, matching and order. | Human, 2026-12-06: agree. Casual-romanization recall for the whole Core track. Script is tested by recognition, matching and order. |
| H3 | Unit 1 had 8 lessons and about 25 items. Keep one unit, or split it into two units to show progress sooner? | Split into "hello and name" (4 lessons) and "goodbyes and politeness" (4 lessons). | Human, 2026-12-06: split. Unit 1 is now "Hello and my name" (4 lessons). Unit 2 is "Goodbyes and politeness" (4 lessons). Every later unit number is one higher than before. |
| H4 | Material outside the 17 units: how many verbs does unit 15 teach (we propose 8 to 10), and where do the other 27 VRB rows, the colours, size and weather words (WRD-29 to WRD-40) and the second-pass items go? | Unit 15 teaches 8 to 10 verbs. The rest goes to the Applied and Advanced tracks. | Human, 2026-12-06: agree. Unit 15 teaches 8 to 10 verbs. The rest goes to the Applied and Advanced tracks (bead i3w.30). |
| H5 | Merged into H4. | | Human, 2026-12-06: answered with H4. |
| H6 | Unit 13: keep a typing preview in the Core track, or wait for the Digital-writing track? | Keep an optional preview. | Human, 2026-12-06: agree. Keep an optional typing preview in unit 13. |
| H7 | A13: add tracing (a gesture item, with a non-gesture alternative)? | Yes, with the alternative. | Human, 2026-12-06: agree. Tracing, with a non-gesture alternative. |
| H8 | Bead OtherTongue-mny (design A or B for casual romanization). The answer changes how romanized recall works in the Core track. | The human chooses. | Human, 2026-12-06: first answered "yes", which did not name A or B, so we asked again. Then: design A. Main display form is the casual messaging romanization. Other forms are shown when the user types an alternative. ISO 15919 is stored, not the default display. Follow-up: bead OtherTongue-aev. |
| H9 | A15: does the time for due reviews count inside the 15 minutes of a lesson? If yes, a lesson has fewer new items, so the track has more lessons overall and H1 changes. | Yes. Re-count the lessons after the first alpha test. | Human, 2026-12-06: yes. Due reviews count inside the 15 minutes. Shorten lessons that also have reviews so the total time is under 15 minutes. Applied in this revision, without waiting for an alpha test: a lesson with reviews carries at most 3 new items (A15, estimate). The track went from 113 to 132 lessons. The alpha test still checks the real time. |

### For the speaker (beads i3w.31 to i3w.33)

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
