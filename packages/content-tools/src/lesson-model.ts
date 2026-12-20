/** What the lesson checks and the lesson report share (ADR-0010 sections 2, 3, 5 and 6). */
import { isDecodable } from '@othertongue/lang-te/akshara';
import type { AksharaKind, MetAkshara } from '@othertongue/lang-te/akshara';
import type {
  Corpus,
  Facet,
  Form,
  Lesson,
  Lexeme,
  Loaded,
  Note,
  Quiz,
  Step,
  Track,
  Verification,
} from './records.ts';

/** A ref: a lexeme, a form or an example (ADR-0010 section 3). */
export interface Item {
  id: string;
  type: 'lexeme' | 'form' | 'example';
  /** The lexeme ID for a lexeme or a form. */
  lexemeId?: string;
  partOfSpeech?: string;
  aksharaKind?: AksharaKind;
  language: string;
  script: string;
  romanization: string;
  /** Every spelling that can name the item in a note. */
  spellings: string[];
  gloss: string;
  ttsText: string;
  audioKey?: string;
  /** The state of the record. A form has the state of its lexeme. */
  state: Verification['state'];
  superseded: boolean;
}

export function resolveItem(corpus: Corpus, id: string): Item | undefined {
  const lexeme = corpus.lexemeById.get(id);
  if (lexeme) return lexemeItem(id, lexeme.rec, lexeme.rec);
  const owned = corpus.formOwner.get(id);
  if (owned) return lexemeItem(id, owned.lexeme.rec, owned.form);
  return exampleItem(corpus, id);
}

/** `part` is the lexeme itself or one of its forms. */
function lexemeItem(id: string, rec: Lexeme, part: Lexeme | Form): Item {
  return {
    id,
    type: part === rec ? 'lexeme' : 'form',
    lexemeId: rec.id,
    partOfSpeech: rec.part_of_speech,
    aksharaKind: rec.part_of_speech === 'akshara' ? rec.akshara_kind : undefined,
    language: rec.language,
    script: part.script,
    romanization: part.romanization_casual[0] ?? '',
    spellings: [
      ...part.romanization_casual,
      part.romanization_iso15919,
      ...(part.accepted_spellings ?? []),
    ],
    gloss: part.gloss_en?.[0] ?? rec.gloss_en?.[0] ?? '',
    ttsText: part.tts_text ?? part.script,
    audioKey: part.audio?.[0],
    state: rec.verification.state,
    superseded: rec.superseded_by !== undefined || part.superseded_by !== undefined,
  };
}

function exampleItem(corpus: Corpus, id: string): Item | undefined {
  const found = corpus.byId.get(id);
  if (found?.rec.type !== 'example') return undefined;
  const ex = corpus.examples.find((e) => e.rec === found.rec)?.rec;
  if (!ex) return undefined;
  return {
    id,
    type: 'example',
    language: ex.language,
    script: ex.script,
    romanization: ex.romanization_casual[0] ?? '',
    spellings: [...ex.romanization_casual, ex.romanization_iso15919],
    gloss: ex.translation_en,
    ttsText: ex.tts_text ?? ex.script,
    audioKey: ex.audio?.[0],
    state: ex.verification.state,
    superseded: ex.superseded_by !== undefined,
  };
}

export function noteById(corpus: Corpus, id: string): Loaded<Note> | undefined {
  return corpus.notes.find((n) => n.rec.id === id);
}

/** Every item ref of a quiz: targets, choices, pairs and accepts. */
export function quizRefs(quiz: Quiz): string[] {
  switch (quiz.type) {
    case 'recognition':
    case 'listening':
      return [quiz.target, ...quiz.choices];
    case 'recall':
    case 'typing':
      return [quiz.target, ...(quiz.accepts ?? [])];
    case 'matching':
      return quiz.pairs;
    case 'tracing':
      return [quiz.target];
  }
}

/** The items that a scored step asks for. Tracing and typing are practice, not scored. */
export function scoredTargets(quiz: Quiz): string[] {
  if (quiz.type === 'tracing' || quiz.type === 'typing') return [];
  return quiz.type === 'matching' ? quiz.pairs : [quiz.target];
}

/** The facets in which the learner meets each ref of a quiz step. */
export function facetsByRef(quiz: Quiz): { ref: string; facets: Facet[] }[] {
  const at = (ref: string, ...facets: Facet[]) => ({ ref, facets });
  switch (quiz.type) {
    case 'recognition':
      return [
        at(quiz.target, quiz.prompt, quiz.answer),
        ...quiz.choices.map((c) => at(c, quiz.answer)),
      ];
    case 'listening':
      return [
        at(quiz.target, 'audio', quiz.answer),
        ...quiz.choices.map((c) => at(c, quiz.answer)),
      ];
    case 'recall':
    case 'typing':
      // The typed answer is the script facet (ADR-0010 section 10, rule 7).
      return [at(quiz.target, quiz.prompt), ...(quiz.accepts ?? []).map((a) => at(a))];
    case 'matching':
      return quiz.pairs.map((p) => at(p, quiz.left, quiz.right));
    case 'tracing':
      return [at(quiz.target)];
  }
}

/** True for a quiz step that has an audio facet. */
export function hasAudioFacet(step: Step): boolean {
  if (step.kind !== 'quiz') return false;
  return facetsByRef(step.quiz).some(({ facets }) => facets.includes('audio'));
}

/** The item refs that a step shows. A note step shows the items of its note. */
export function stepRefs(corpus: Corpus, step: Step): string[] {
  if (step.kind === 'present') return step.items;
  if (step.kind === 'quiz') return quizRefs(step.quiz);
  return noteById(corpus, step.note)?.rec.items ?? [];
}

/** Every item ref that a lesson uses: its new items and the refs of its steps. */
export function lessonRefs(corpus: Corpus, lesson: Pick<Lesson, 'new_items' | 'steps'>) {
  return new Set([...lesson.new_items, ...lesson.steps.flatMap((s) => stepRefs(corpus, s))]);
}

export interface Course {
  track: Loaded<Track>;
  /** The lessons in track order, each once. */
  lessons: Loaded<Lesson>[];
}

export function courses(corpus: Corpus): Course[] {
  const units = new Map(corpus.units.map((u) => [u.rec.id, u]));
  const lessons = new Map(corpus.lessons.map((l) => [l.rec.id, l]));
  const seen = new Set<string>();
  return corpus.tracks.map((track) => {
    const list: Loaded<Lesson>[] = [];
    for (const unitId of track.rec.units) {
      for (const id of units.get(unitId)?.rec.lessons ?? []) {
        const lesson = lessons.get(id);
        if (!lesson || seen.has(id)) continue;
        seen.add(id);
        list.push(lesson);
      }
    }
    return { track, lessons: list };
  });
}

function metAksharas(corpus: Corpus, met: ReadonlySet<string>): MetAkshara[] {
  const out: MetAkshara[] = [];
  for (const id of met) {
    const item = resolveItem(corpus, id);
    if (item?.aksharaKind) out.push({ kind: item.aksharaKind, script: item.script });
  }
  return out;
}

/**
 * Can a script lesson quiz this word although no step showed it? It is a word (not a phrase, an
 * example or a script item) whose akshara are all met (ADR-0010 section 3, rule 5).
 */
export function isDecodableRef(
  corpus: Corpus,
  lesson: Lesson,
  item: Item,
  met: ReadonlySet<string>,
): boolean {
  if (lesson.strand !== 'script' || item.type === 'example') return false;
  if (item.partOfSpeech === 'akshara' || item.partOfSpeech === 'phrase') return false;
  return isDecodable(item.script, metAksharas(corpus, met));
}
