/**
 * The state of each lesson in both pack modes (ADR-0010 section 6, ADR-0012 sections 1 to 3).
 * The validator prints it. The pack build uses it too. No state is a failure.
 */
import { escapeControl } from './errors.ts';
import { courses, isDecodableRef, noteById, resolveItem, stepRefs } from './lesson-model.ts';
import type { Corpus, Lesson, Verification } from './records.ts';

/** The status of the audio entry of a key, or undefined when no entry exists. */
export type ClipStatus = (audioKey: string) => string | undefined;

export type ModeState = 'verified' | 'draft' | 'left out';
type Mode = 'strict' | 'alpha';

export interface LessonState {
  id: string;
  /** A strict pack keeps only `verified` lessons. */
  strict: Exclude<ModeState, 'draft'>;
  /** An alpha pack keeps `verified` and `draft` lessons. */
  alpha: ModeState;
  /** Refs that are not `native-verified`, lowest verification first. */
  refs: { id: string; state: Verification['state'] | 'missing' }[];
  /** Audio keys of the lesson with no `approved` entry. */
  clips: { item: string; key: string; status: string }[];
  /** Quiz refs that no kept lesson or earlier step teaches, for each mode (the repeat rule). */
  untaught: Record<Mode, string[]>;
}

const RANK = { missing: 0, draft: 1, 'agent-checked': 2, 'native-verified': 3 };
const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The records and clips that stop a lesson from being verified (section 6, items 1 and 2). */
function findBlockers(
  corpus: Corpus,
  lesson: Lesson,
  clipStatus: ClipStatus,
): Pick<LessonState, 'refs' | 'clips'> {
  const refs = new Map<string, LessonState['refs'][number]['state']>();
  const clips: LessonState['clips'] = [];
  const items = new Set([...lesson.new_items, ...lesson.steps.flatMap((s) => stepRefs(corpus, s))]);
  for (const step of lesson.steps) {
    if (step.kind !== 'note') continue;
    refs.set(step.note, noteById(corpus, step.note)?.rec.verification.state ?? 'missing');
  }
  for (const id of items) {
    const item = resolveItem(corpus, id);
    refs.set(id, item?.state ?? 'missing');
    if (item?.audioKey === undefined) continue;
    const status = clipStatus(item.audioKey) ?? 'missing';
    if (status !== 'approved') clips.push({ item: id, key: item.audioKey, status });
  }
  return {
    refs: [...refs]
      .filter(([, state]) => state !== 'native-verified')
      .map(([id, state]) => ({ id, state }))
      .sort((a, b) => RANK[a.state] - RANK[b.state] || compare(a.id, b.id)),
    clips: clips.sort((a, b) => compare(a.item, b.item)),
  };
}

/** The quiz refs of a lesson that `met` (kept earlier lessons) and earlier steps do not teach. */
function untaughtRefs(corpus: Corpus, lesson: Lesson, met: ReadonlySet<string>): string[] {
  const now = new Set(met);
  const out = new Set<string>();
  for (const step of lesson.steps) {
    if (step.kind === 'present') for (const id of step.items) now.add(id);
    if (step.kind !== 'quiz') continue;
    for (const id of stepRefs(corpus, step)) {
      const item = resolveItem(corpus, id);
      if (now.has(id) || (item && isDecodableRef(corpus, lesson, item, now))) continue;
      out.add(id);
    }
  }
  return [...out];
}

/** The lessons of every track, in track order. */
export function lessonStates(
  corpus: Corpus,
  clipStatus: ClipStatus = () => undefined,
): LessonState[] {
  return courses(corpus).flatMap(({ lessons }) => {
    const met = {
      strict: { speech: new Set<string>(), script: new Set<string>() },
      alpha: { speech: new Set<string>(), script: new Set<string>() },
    };
    // A lesson depends only on earlier lessons, so one pass in track order reaches the result of
    // "repeat until nothing changes" (section 6, rule 2).
    return lessons.map(({ rec }) => {
      const { refs, clips } = findBlockers(corpus, rec, clipStatus);
      const draft = refs.length > 0 || clips.length > 0;
      const blocked = {
        strict: draft,
        alpha: refs.some((x) => x.state === 'draft' || x.state === 'missing'),
      };
      const untaught: LessonState['untaught'] = { strict: [], alpha: [] };
      /** Apply the repeat rule in one mode. A kept lesson teaches its items to later lessons. */
      const keep = (mode: Mode): boolean => {
        const seen = met[mode][rec.strand];
        untaught[mode] = untaughtRefs(corpus, rec, seen);
        if (blocked[mode] || untaught[mode].length > 0) return false;
        for (const step of rec.steps) {
          if (step.kind === 'present') for (const id of step.items) seen.add(id);
        }
        return true;
      };
      const strict = keep('strict') ? 'verified' : 'left out';
      const alpha = !keep('alpha') ? 'left out' : draft ? 'draft' : 'verified';
      return {
        id: rec.id,
        strict,
        alpha,
        refs,
        clips,
        untaught,
      };
    });
  });
}

/** One line for each lesson (lesson spec, "Lesson states in the report"). */
export function formatLessonStates(states: LessonState[]): string {
  if (states.length === 0) return 'Lessons: (none)';
  const lines = states.map((s) => {
    const parts = [`  ${s.id}: strict ${s.strict}, alpha ${s.alpha}`];
    if (s.refs.length > 0) {
      parts.push(`not native-verified: ${s.refs.map((x) => `${x.id} (${x.state})`).join(', ')}`);
    }
    if (s.clips.length > 0) {
      const clips = s.clips.map((c) => `${c.item} ${c.key.slice(0, 12)} (${c.status})`);
      parts.push(`clips not approved: ${clips.join(', ')}`);
    }
    for (const mode of ['strict', 'alpha'] as const) {
      if (s.untaught[mode].length > 0) {
        parts.push(`not taught in a kept lesson (${mode}): ${s.untaught[mode].join(', ')}`);
      }
    }
    return escapeControl(parts.join('; '));
  });
  const count = (mode: Mode) => states.filter((s) => s[mode] !== 'left out').length;
  return [
    `Lessons: ${states.length} (a strict pack keeps ${count('strict')}, an alpha pack keeps ${count('alpha')})`,
    ...lines,
  ].join('\n');
}
