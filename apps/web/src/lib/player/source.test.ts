// openLessonSource against a pack that the real installer put into IndexedDB.
import 'fake-indexeddb/auto';
import { compareAnswer } from '@othertongue/lang-te/text';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lesson, records, stubCompare } from '../../test/lesson-fixtures';
import { createLessonEngine, LessonInputError } from '../lesson/engine';
import type { ContentRecord, DueReviewStep, Step } from '../lesson/types';
import { openContentDb } from '../packs/db';
import { installLatestPack } from '../packs/packs';
import { createItems } from './items';
import { LessonUnavailableError, openLessonSource, type ChooseDueReviews } from './source';

/** The fixture in the shape of `pack.json`: no `type` or `language` on lessons and notes. */
function packLesson(more: Record<string, unknown> = {}) {
  const { id, strand, title_en, new_items, steps } = lesson;
  return { id, strand, title_en, new_items, steps, draft: false, ...more };
}

const items = records.filter((record) => record.type !== 'note');
const notes = [{ id: 'te-note-family', text_en: 'Test text.', items: ['te-amma', 'te-akka'] }];

async function install(
  version: number,
  { lessons = [packLesson()], packItems = items as ContentRecord[] } = {},
) {
  const data = JSON.stringify({
    packId: 'te-core',
    version,
    schemaVersion: 1,
    items: packItems,
    tracks: [{ id: 'te-track-core', title_en: 'Core', units: ['te-unit-test'] }],
    units: [{ id: 'te-unit-test', title_en: 'Unit', lessons: lessons.map((l) => l.id) }],
    lessons,
    notes,
  });
  const bytes = new TextEncoder().encode(data);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const manifest = {
    packId: 'te-core',
    version,
    schemaVersion: 1,
    minAppVersion: '0.1.0',
    byteLength: bytes.length,
    sha256: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''),
    itemCount: packItems.length,
    files: [],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) =>
      String(url).endsWith('manifest.json')
        ? new Response(JSON.stringify(manifest))
        : new Response(data),
    ),
  );
  await installLatestPack('te-core');
  // No network from here on: a lesson loads from the device.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Promise.reject(new TypeError('offline'))),
  );
}

const loadLesson = async (lessonId: string, choose?: ChooseDueReviews) =>
  (await openLessonSource(lessonId))(choose);

const ids = (list: { id: string }[]) => list.map((record) => record.id).sort();

beforeEach(async () => {
  vi.stubGlobal('caches', {
    keys: async () => [],
    open: async () => ({ keys: async () => [], put: async () => {}, match: async () => undefined }),
  });
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: { request: async (_name: string, fn: () => Promise<unknown>) => fn() },
  });
  await (await openContentDb()).delete();
});
afterEach(() => vi.unstubAllGlobals());

describe('openLessonSource', () => {
  it('reads a lesson and the records of its steps from the installed pack', async () => {
    await install(1);
    const loaded = await loadLesson(lesson.id);
    expect(loaded.lesson).toEqual(lesson);
    expect(loaded.draft).toBe(false);
    // `te-kaalu` and `te-kannu` are in the pack, but no step needs them.
    expect(ids(loaded.records)).toEqual([
      'te-akka',
      'te-akshara-a',
      'te-amma',
      'te-anna',
      'te-note-family',
    ]);
    expect(loaded.records.find((r) => r.type === 'note')).toMatchObject({ text_en: 'Test text.' });
    expect(() =>
      createLessonEngine(stubCompare).startLesson({ ...loaded, dueReviews: [], seed: 1 }),
    ).not.toThrow();
  });

  it('gets the kin rules of the pack, for the line beside an English prompt', async () => {
    const rule = {
      type: 'kin-rule',
      id: 'te-kin-test',
      paths: ['eB'],
      speaker: 'any',
      rel_age_to_speaker: 'any',
      terms: [{ id: 'te-anna', use: 'both' }],
    };
    await install(1, { packItems: [...items, rule as unknown as ContentRecord] });
    const loaded = await loadLesson(lesson.id);
    expect(loaded.kinRules).toEqual([expect.objectContaining(rule)]);
    expect(createItems(loaded.records, loaded.kinRules).item('te-anna').about).toBe(
      'Kin term · your older brother',
    );
  });

  it('gets the lexeme of a form, and the items that only a note lists', async () => {
    const steps: Step[] = [
      { kind: 'present', items: ['te-kannu-plural'], say_aloud: false },
      { kind: 'note', note: 'te-note-family' },
    ];
    await install(1, { lessons: [packLesson({ steps, new_items: [] })] });
    expect(ids((await loadLesson(lesson.id)).records)).toEqual([
      'te-akka',
      'te-amma',
      'te-kannu',
      'te-note-family',
    ]);
  });

  it('gets the record of a new item that no step uses, for the end screen', async () => {
    await install(1, { lessons: [packLesson({ new_items: ['te-kaalu', 'te-kannu-plural'] })] });
    const loaded = await loadLesson(lesson.id);
    const shown = createItems(loaded.records);
    expect(loaded.lesson.new_items.map((ref) => shown.item(ref).script)).toEqual(['కాలు', 'కళ్ళు']);
  });

  it.each([
    ['true', true],
    ['absent', undefined],
  ])('is a draft when the pack flag is %s', async (_name, draft) => {
    await install(1, { lessons: [packLesson({ draft })] });
    expect((await loadLesson(lesson.id)).draft).toBe(true);
  });

  it('reads the new version after an update', async () => {
    await install(1);
    await install(2, { lessons: [packLesson({ title_en: 'New title' })] });
    expect((await loadLesson(lesson.id)).lesson.title_en).toBe('New title');
  });

  it('leaves out a record that the pack does not have, so the engine reports it', async () => {
    await install(1, { packItems: items.filter((r) => r.id !== 'te-anna') });
    const loaded = await loadLesson(lesson.id);
    expect(() =>
      createLessonEngine(stubCompare).startLesson({ ...loaded, dueReviews: [], seed: 1 }),
    ).toThrow(expect.objectContaining({ constructor: LessonInputError, missingRefs: ['te-anna'] }));
  });

  it('gets the records of the due reviews, also those that no lesson step needs', async () => {
    await install(1);
    const due: DueReviewStep = {
      kind: 'quiz',
      quiz: {
        type: 'recognition',
        target: 'te-kaalu',
        prompt: 'script',
        answer: 'gloss',
        choices: ['te-kannu'],
      },
    };
    const loaded = await loadLesson(lesson.id, () => [due]);
    expect(loaded.dueReviews).toEqual([due]);
    expect(ids(loaded.records)).toEqual(expect.arrayContaining(['te-kaalu', 'te-kannu']));
    const { state } = createLessonEngine(stubCompare).startLesson({
      ...loaded,
      dueReviews: loaded.dueReviews!,
      seed: 1,
    });
    expect(state.steps).toHaveLength(lesson.steps.length + 1);
  });

  it('gets the records of a recall due review, also its accepted words', async () => {
    await install(1);
    const due: DueReviewStep = {
      kind: 'quiz',
      quiz: { type: 'recall', target: 'te-kaalu', prompt: 'gloss', accepts: ['te-kannu'] },
    };
    const loaded = await loadLesson(lesson.id, () => [due]);
    expect(ids(loaded.records)).toEqual(expect.arrayContaining(['te-kaalu', 'te-kannu']));

    // The learner can answer it with the accepted word.
    const engine = createLessonEngine(compareAnswer);
    const { state } = engine.startLesson({ ...loaded, dueReviews: loaded.dueReviews!, seed: 1 });
    const accepted = createItems(loaded.records).item('te-kannu').script;
    const { events } = engine.advance(state, { type: 'answer', value: accepted });
    expect(events).toEqual([
      expect.objectContaining({ item: 'te-kaalu', quizType: 'recall', outcome: 'correct' }),
    ]);
  });

  it('gives the chooser the rows of the pack, the lesson and its draft flag', async () => {
    await install(1, { lessons: [packLesson({ draft: undefined })] });
    const choose = vi.fn(() => []);
    await loadLesson(lesson.id, choose);
    expect(choose).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ type: 'track' })]),
      { lesson, draft: true },
    );
  });

  it('has no lesson when no pack is installed', async () => {
    await expect(loadLesson(lesson.id)).rejects.toThrow(LessonUnavailableError);
  });

  it('has no lesson that the pack does not have, also for the ID of another record', async () => {
    await install(1);
    await expect(loadLesson('te-lesson-other')).rejects.toThrow(LessonUnavailableError);
    await expect(loadLesson('te-amma')).rejects.toThrow(LessonUnavailableError);
  });
});
