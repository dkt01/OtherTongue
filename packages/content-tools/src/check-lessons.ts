/**
 * Lesson steps, quizzes and the new-item budget (ADR-0010 sections 3 to 7). The script item and
 * decodable word rules of v1 are Telugu only.
 */
import { hasRareLetter } from '@othertongue/lang-te/akshara';
import type { AksharaKind } from '@othertongue/lang-te/akshara';
import { ZWJ, ZWNJ } from '@othertongue/lang-te/text';
import { checkItemRef } from './check-course.ts';
import {
  courses,
  facetsByRef,
  isDecodableRef,
  noteById,
  quizRefs,
  resolveItem,
  scoredTargets,
  stepRefs,
} from './lesson-model.ts';
import type { Course, Item } from './lesson-model.ts';
import type { Corpus, Facet, Lesson, Loaded, Quiz } from './records.ts';
import type { Report } from './report.ts';

/** ADR-0010 section 7, rule 1 (curriculum A15). */
export const NEW_ITEM_BUDGET = 3;
export const FIRST_LESSON_BUDGET = 5;

const ALL_SCORED: Quiz['type'][] = ['recognition', 'listening', 'matching'];
const FULL: Quiz['type'][] = [...ALL_SCORED, 'tracing'];

/** The v1 quiz types of each `akshara_kind` (ADR-0010 section 4, the kind table). */
const AKSHARA_QUIZZES: Record<AksharaKind, Quiz['type'][]> = {
  vowel: FULL,
  consonant: FULL,
  syllable: FULL,
  'vowel-sign': FULL,
  anusvara: ALL_SCORED,
  visarga: ['recognition'],
  virama: [],
  doubled: [],
  conjunct: [],
};

/** These are tested only through words (ADR-0010 section 4, rule 10). */
const THROUGH_WORDS: AksharaKind[] = ['virama', 'doubled', 'conjunct'];

interface Where {
  file: string;
  id: string;
}

/** The value that the learner sees or hears for one facet of an item. */
function facetValue(item: Item, facet: Facet): string {
  const value = {
    script: item.script,
    audio: item.ttsText,
    gloss: item.gloss,
    romanization: item.romanization,
  }[facet];
  return value.normalize('NFC').replaceAll(ZWNJ, '').replaceAll(ZWJ, '').toLowerCase();
}

function checkDistinct(r: Report, at: Where, field: string, items: Item[], facet: Facet): void {
  const seen = new Map<string, string>();
  for (const item of items) {
    const value = facetValue(item, facet);
    const first = seen.get(value);
    if (first !== undefined) {
      r.error(
        at.file,
        at.id,
        field,
        `"${first}" and "${item.id}" have the same ${facet} value on the screen`,
      );
    } else seen.set(value, item.id);
  }
}

/** The rules of one quiz that need no lesson order (section 4, rule 9 and section 5). */
function checkQuiz(corpus: Corpus, r: Report, at: Where, field: string, quiz: Quiz): void {
  const fail = (name: string, problem: string) =>
    r.error(at.file, at.id, `${field}.${name}`, problem);

  if (quiz.type === 'recognition' && quiz.prompt === quiz.answer) {
    fail('answer', 'prompt and answer must be different facets');
  }
  if (quiz.type === 'listening' && quiz.answer === 'audio') {
    fail('answer', 'the prompt of a listening step is audio; the answer must be another facet');
  }
  if (quiz.type === 'matching' && quiz.left === quiz.right) {
    fail('right', 'left and right must be different facets');
  }
  if (quiz.type === 'recall' || quiz.type === 'typing') {
    if (resolveItem(corpus, quiz.target)?.type === 'example') {
      fail('target', `a ${quiz.type} target is a lexeme or a form, never an example`);
    }
  }
  if (quiz.type === 'typing') {
    if (quiz.accepts?.some((id) => resolveItem(corpus, id)?.type === 'example')) {
      fail('accepts', 'a typing accepts entry is a lexeme or a form, never an example');
    }
  }
  if (quiz.type === 'tracing' && !resolveItem(corpus, quiz.target)?.aksharaKind) {
    fail('target', 'a tracing target is a script item (part_of_speech "akshara")');
  }

  for (const { ref, facets } of facetsByRef(quiz)) {
    const item = resolveItem(corpus, ref);
    const kind = item?.aksharaKind;
    if (!item || !kind) continue;
    const rare = hasRareLetter(item.script);
    let allowed = AKSHARA_QUIZZES[kind];
    if (rare) allowed = allowed.filter((t) => t === 'recognition');
    if (!allowed.includes(quiz.type)) {
      const what = rare ? 'a rare letter' : `akshara_kind "${kind}"`;
      const list = allowed.length === 0 ? 'no quiz step' : allowed.join(', ');
      fail('type', `"${ref}" is ${what}; it allows ${list}, not ${quiz.type}`);
    }
    for (const facet of new Set(facets)) {
      if (facet === 'gloss' || facet === 'romanization') {
        fail('type', `"${ref}" is a script item; it has no ${facet} facet in a quiz`);
      }
    }
  }

  const resolved = (refs: string[]) =>
    refs.map((ref) => resolveItem(corpus, ref)).filter((i) => i !== undefined);
  if (quiz.type === 'recognition' || quiz.type === 'listening') {
    if (quiz.choices.includes(quiz.target)) fail('choices', 'a choice must not be the target');
    else checkDistinct(r, at, `${field}.choices`, resolved(quizRefs(quiz)), quiz.answer);
  }
  if (quiz.type === 'matching' && quiz.left !== quiz.right) {
    const pairs = resolved(quiz.pairs);
    checkDistinct(r, at, `${field}.pairs`, pairs, quiz.left);
    checkDistinct(r, at, `${field}.pairs`, pairs, quiz.right);
  }
}

/**
 * A word step whose other facet is romanization tests little with letter names: the names are close
 * to the casual form (ADR-0010 section 5, rule 13, "Limit"). A step of letters only is not warned.
 */
function warnNamedRomanization(corpus: Corpus, r: Report, at: Where, field: string, quiz: Quiz) {
  const sides =
    quiz.type === 'recognition'
      ? [quiz.prompt, quiz.answer]
      : quiz.type === 'matching'
        ? [quiz.left, quiz.right]
        : [];
  if (!sides.includes('script') || !sides.includes('romanization')) return;
  const word = scoredTargets(quiz).some((ref) => {
    const item = resolveItem(corpus, ref);
    return item !== undefined && item.aksharaKind === undefined;
  });
  if (!word) return;
  r.warn(
    at.file,
    at.id,
    field,
    'a word step with "script" and "romanization" tests little with letter names. Use letters only, or add a meaning facet.',
  );
}

/** Refs, quiz fields and warnings of one lesson, with no lesson order. */
function checkLesson(corpus: Corpus, r: Report, { file, rec }: Loaded<Lesson>): void {
  const at = { file, id: rec.id };
  const ref = (field: string, target: string) =>
    checkItemRef(corpus, r, { ...at, field, language: rec.language }, target);

  rec.new_items.forEach((item, i) => ref(`new_items[${i}]`, item));

  rec.steps.forEach((step, i) => {
    const field = `steps[${i}]`;
    if (step.kind === 'present') {
      step.items.forEach((item, j) => ref(`${field}.items[${j}]`, item));
      const fade = step.romanization === 'fade' || step.romanization === 'hide';
      if (fade && rec.strand === 'speech') {
        r.warn(file, rec.id, `${field}.romanization`, `"${step.romanization}" in a speech lesson`);
      }
    } else if (step.kind === 'note') {
      const note = noteById(corpus, step.note);
      if (!note) {
        if (!corpus.skippedIds.has(step.note)) {
          r.error(file, rec.id, `${field}.note`, `"${step.note}" is not a note`);
        }
      } else if (note.rec.language !== rec.language) {
        r.error(file, rec.id, `${field}.note`, `"${step.note}" is a ${note.rec.language} note`);
      } else if (note.rec.superseded_by !== undefined) {
        r.error(file, rec.id, `${field}.note`, `"${step.note}" is superseded`);
      }
    } else {
      const quiz = step.quiz;
      if (quiz.type === 'typing' && rec.strand === 'speech') {
        r.error(file, rec.id, `${field}.quiz.type`, 'a typing step is in a script lesson only');
      }
      const good = quizRefs(quiz).map((item) => ref(`${field}.quiz`, item));
      if (good.every(Boolean)) {
        checkQuiz(corpus, r, at, `${field}.quiz`, quiz);
        warnNamedRomanization(corpus, r, at, `${field}.quiz`, quiz);
      }
    }
  });

  // A doubled or conjunct item is tested through a word that contains it (section 4, rule 10).
  // A typing step is practice: not a scored step, but its target is a quiz target.
  const targets = rec.steps.flatMap((s) => (s.kind === 'quiz' ? scoredTargets(s.quiz) : []));
  const typed = rec.steps.flatMap((s) =>
    s.kind === 'quiz' && s.quiz.type === 'typing' ? [s.quiz.target] : [],
  );
  const scripts = [...targets, ...typed].map((t) => resolveItem(corpus, t)?.script ?? '');
  rec.new_items.forEach((id, i) => {
    const item = resolveItem(corpus, id);
    const kind = item?.aksharaKind;
    if (!item) return;
    const field = `new_items[${i}]`;
    if (kind && THROUGH_WORDS.includes(kind)) {
      if (kind !== 'virama' && !scripts.some((s) => s.includes(item.script))) {
        r.warn(file, rec.id, field, `no quiz target of this lesson contains "${id}"`);
      }
    } else if (!targets.includes(id)) {
      r.warn(file, rec.id, field, `no scored quiz step of this lesson asks for "${id}"`);
    }
  });
}

/** Met, note and budget rules, in track order (sections 3, 4 and 7). */
function checkOrder(corpus: Corpus, r: Report, course: Course): void {
  const metBy = { speech: new Set<string>(), script: new Set<string>() };
  const taughtBy = new Map<string, string>();

  course.lessons.forEach(({ file, rec }, position) => {
    const budget = position === 0 ? FIRST_LESSON_BUDGET : NEW_ITEM_BUDGET;
    if (rec.new_items.length > budget) {
      r.warn(
        file,
        rec.id,
        'new_items',
        `${rec.new_items.length} new items; the budget of this lesson is ${budget}`,
      );
    }
    rec.new_items.forEach((id, i) => {
      const first = taughtBy.get(id);
      if (first !== undefined) {
        r.error(file, rec.id, `new_items[${i}]`, `"${id}" is already new in "${first}"`);
      } else taughtBy.set(id, rec.id);
    });

    const met = metBy[rec.strand];
    const here = new Set<string>();
    const early = new Set<string>();
    rec.steps.forEach((step, i) => {
      const field = `steps[${i}]`;
      if (step.kind === 'present') {
        for (const id of step.items) {
          here.add(id);
          met.add(id);
        }
        return;
      }
      if (step.kind === 'note') {
        for (const id of stepRefs(corpus, step)) {
          if (!met.has(id)) r.warn(file, rec.id, `${field}.note`, `"${id}" is not met before`);
        }
        return;
      }
      const quiz = step.quiz;
      for (const { ref, facets } of facetsByRef(quiz)) {
        const item = resolveItem(corpus, ref);
        if (!item) continue;
        if (rec.new_items.includes(ref) && !here.has(ref)) {
          if (!early.has(ref)) {
            r.error(
              file,
              rec.id,
              `${field}.quiz`,
              `new item "${ref}" needs a present step of this lesson before this quiz`,
            );
          }
          early.add(ref);
          continue;
        }
        if (met.has(ref)) continue;
        if (!isDecodableRef(corpus, rec, item, met)) {
          r.error(
            file,
            rec.id,
            `${field}.quiz`,
            `"${ref}" is not met earlier in the ${rec.strand} strand`,
          );
        } else if (quiz.type === 'typing') {
          // Only the target of an audio prompt can be a decodable word (section 5, rule 14).
          if (ref !== quiz.target || quiz.prompt !== 'audio') {
            r.error(
              file,
              rec.id,
              `${field}.quiz`,
              `"${ref}" is only decodable: a typing step takes it only as the target of an "audio" prompt`,
            );
          }
        } else if (!ALL_SCORED.includes(quiz.type) || facets.includes('gloss')) {
          r.error(
            file,
            rec.id,
            `${field}.quiz`,
            `"${ref}" is only decodable: use recognition, listening or matching, with no gloss facet`,
          );
        }
      }
    });
    rec.new_items.forEach((id, i) => {
      if (!here.has(id) && !early.has(id) && resolveItem(corpus, id)) {
        r.error(file, rec.id, `new_items[${i}]`, `no present step of this lesson shows "${id}"`);
      }
    });
  });
}

/** The facet pairs that a due review can copy (section 7, rule 2). */
function copyKeys(quiz: Quiz): string[] {
  if (quiz.type === 'recognition') return [`${quiz.target} ${quiz.prompt} ${quiz.answer}`];
  if (quiz.type === 'listening') return [`${quiz.target} audio ${quiz.answer}`];
  if (quiz.type === 'recall') return [`${quiz.target} ${quiz.prompt} script`];
  return [];
}

/** Warnings across one track (sections 5 and 7). */
function checkTrack(corpus: Corpus, r: Report, course: Course): void {
  const steps = course.lessons.flatMap(({ file, rec }) =>
    rec.steps.map((step, i) => ({ file, rec, step, field: `steps[${i}]` })),
  );
  const copyable = new Set(
    steps.flatMap(({ step }) => (step.kind === 'quiz' ? copyKeys(step.quiz) : [])),
  );
  for (const { file, rec, step, field } of steps) {
    if (step.kind !== 'quiz' || step.quiz.type !== 'matching') continue;
    const { pairs, left, right } = step.quiz;
    for (const ref of pairs) {
      if (!copyable.has(`${ref} ${left} ${right}`)) {
        r.warn(
          file,
          rec.id,
          `${field}.quiz`,
          `no recognition, listening or recall step asks "${ref}" from ${left} to ${right}, so a due review cannot copy this pair`,
        );
      }
    }
  }

  const glosses = new Map<string, string>();
  const seen = new Set<string>();
  for (const { step } of steps) {
    for (const ref of stepRefs(corpus, step)) {
      const id = resolveItem(corpus, ref)?.lexemeId;
      if (id === undefined || seen.has(id)) continue;
      seen.add(id);
      const lex = corpus.lexemeById.get(id);
      if (!lex || lex.rec.part_of_speech === 'akshara') continue;
      const gloss = (lex.rec.gloss_en[0] ?? '').toLowerCase();
      const first = glosses.get(gloss);
      if (first !== undefined) {
        r.warn(lex.file, id, 'gloss_en', `"${first}" has the same main gloss in this track`);
      } else glosses.set(gloss, id);
    }
  }
}

/** The lessons that are not retired. A retired lesson ships in no pack. */
export function activeLessons(corpus: Corpus): Loaded<Lesson>[] {
  const listed = new Set(corpus.units.flatMap((u) => u.rec.lessons));
  return corpus.lessons.filter(({ rec }) => listed.has(rec.id) || !corpus.shippedIds.has(rec.id));
}

export function checkLessons(corpus: Corpus, r: Report): void {
  // A retired lesson can name superseded items, so it gets no ref check.
  for (const lesson of activeLessons(corpus)) checkLesson(corpus, r, lesson);
  for (const course of courses(corpus)) {
    checkOrder(corpus, r, course);
    checkTrack(corpus, r, course);
  }
}
