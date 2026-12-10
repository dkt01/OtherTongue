import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPack } from '../src/pack/build.ts';
import { checkRelease } from '../src/pack/release.ts';
import { course, AMMA } from './course.ts';
import { runTree } from './helpers.ts';

const make = () => {
  const tree = course();
  const result = runTree(tree);
  assert.deepEqual(result.errors, []);
  for (const { rec: lesson } of result.corpus.lessons) {
    lesson.steps = lesson.steps.filter(
      (step) =>
        step.kind !== 'quiz' ||
        (step.quiz.type !== 'listening' &&
          !(
            step.quiz.type === 'recognition' &&
            (step.quiz.prompt === 'audio' || step.quiz.answer === 'audio')
          ) &&
          !(
            step.quiz.type === 'matching' &&
            (step.quiz.left === 'audio' || step.quiz.right === 'audio')
          )),
    );
  }
  return result.corpus;
};

test('strict excludes unverified lessons and alpha marks them as draft', () => {
  const corpus = make();
  const item = corpus.lexemeById.get(AMMA);
  assert.ok(item);
  item.rec.verification.state = 'agent-checked';
  const strict = buildPack({ corpus, language: 'te', version: 1 });
  const alpha = buildPack({ corpus, language: 'te', version: 1, mode: 'alpha' });
  assert.equal(strict.manifest.mode, 'strict');
  assert.equal(alpha.manifest.mode, 'alpha');
  assert.ok(!strict.pack.lessons.some((lesson) => lesson.id === 'te-lesson-hello'));
  assert.equal(alpha.pack.lessons.find((lesson) => lesson.id === 'te-lesson-hello')?.draft, true);
  assert.ok(alpha.pack.units.some((unit) => unit.lessons.includes('te-lesson-hello')));
  assert.ok(strict.pack.units.every((unit) => !unit.lessons.includes('te-lesson-hello')));
  assert.ok(
    strict.pack.tracks.every((track) =>
      track.units.every((id) => strict.pack.units.some((unit) => unit.id === id)),
    ),
  );
  assert.notEqual(strict.contentSha256, alpha.contentSha256);
});

test('release check rejects omissions unless each is overridden', () => {
  const corpus = make();
  const item = corpus.lexemeById.get(AMMA);
  assert.ok(item);
  item.rec.verification.state = 'agent-checked';
  const build = buildPack({ corpus, language: 'te', version: 1 });
  const previous = [{ ...build.manifest, version: 0 + 1, lessonIds: ['te-lesson-hello'] }];
  assert.throws(() => checkRelease([build], corpus, previous, false, []), /te-lesson-hello/);
  assert.doesNotThrow(() => checkRelease([build], corpus, previous, false, ['te-lesson-hello']));
  assert.throws(() => checkRelease([build], corpus, previous, false, ['te-other']), /override/);
  assert.throws(() => checkRelease([build], corpus, [], true, []), /omits/);
});

test('notes referenced by kept lessons are present without review metadata', () => {
  const corpus = make();
  const build = buildPack({ corpus, language: 'te', version: 1 });
  assert.ok(build.pack.notes.some((note) => note.id === 'te-note-sister'));
  assert.ok(!JSON.stringify(build.pack.notes).includes('verification'));
});

test('strict refuses a listening step without a shipped clip; alpha keeps it', () => {
  const corpus = runTree(course()).corpus;
  assert.throws(() => buildPack({ corpus, language: 'te', version: 1 }), /audio quiz/);
  assert.ok(
    buildPack({ corpus, language: 'te', version: 1, mode: 'alpha' }).pack.lessons.some((lesson) =>
      lesson.steps.some((step) => step.kind === 'quiz' && step.quiz.type === 'listening'),
    ),
  );
});

test('a deleted previously released lesson still needs an override', () => {
  const corpus = make();
  const id = 'te-lesson-hello';
  corpus.lessons = corpus.lessons.filter(({ rec }) => rec.id !== id);
  for (const { rec: unit } of corpus.units)
    unit.lessons = unit.lessons.filter((lesson) => lesson !== id);
  corpus.shippedIds.add(id);
  const built = buildPack({ corpus, language: 'te', version: 1 });
  assert.throws(
    () => checkRelease([built], corpus, [{ ...built.manifest, lessonIds: [id] }], false, []),
    /te-lesson-hello/,
  );
  assert.doesNotThrow(() =>
    checkRelease([built], corpus, [{ ...built.manifest, lessonIds: [id] }], false, [id]),
  );
});

test('a shipped, authored lesson removed from all units is retired', () => {
  const corpus = make();
  const id = 'te-lesson-hello';
  for (const { rec: unit } of corpus.units)
    unit.lessons = unit.lessons.filter((lesson) => lesson !== id);
  corpus.shippedIds.add(id);
  const built = buildPack({ corpus, language: 'te', version: 1 });
  assert.doesNotThrow(() =>
    checkRelease([built], corpus, [{ ...built.manifest, lessonIds: [id] }], false, []),
  );
});
