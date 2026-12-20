import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { hasAudioFacet, stepRefs } from '../src/lesson-model.ts';
import { assertNoDraft, buildPack } from '../src/pack/build.ts';
import { checkRelease } from '../src/pack/release.ts';
import { writePack } from '../src/pack/write.ts';
import { A, AKKA, AMMA, course, MMA } from './course.ts';
import { runTree, tempFolder } from './helpers.ts';

const make = () => {
  const tree = course();
  const result = runTree(tree);
  assert.deepEqual(result.errors, []);
  for (const { rec: lesson } of result.corpus.lessons) {
    lesson.steps = lesson.steps.filter((step) => !hasAudioFacet(step));
  }
  return result.corpus;
};

test('a pack with no font references contains no font assets', () => {
  const built = buildPack({ corpus: make(), language: 'te', version: 1 });
  assert.ok(built.pack.lessons.length > 0);
  assert.deepEqual(built.manifest.files, []);
  assert.deepEqual(built.assets, []);
});

test('each kept lesson font and its license ship once with their size and hash', () => {
  const corpus = make();
  const options = { corpus, language: 'te', version: 1 };
  const fonts = ['chathura', 'lakki-reddy', 'ntr', 'suravaram', 'timmana'];
  const hello = corpus.lessons.find(({ rec }) => rec.id === 'te-lesson-hello');
  const letters = corpus.lessons.find(({ rec }) => rec.id === 'te-lesson-letters');
  const amma = corpus.lexemeById.get(AMMA);
  assert.ok(hello && letters && amma);
  const helloPresent = hello.rec.steps.find((step) => step.kind === 'present');
  const lettersPresent = letters.rec.steps.find((step) => step.kind === 'present');
  assert.ok(helloPresent && lettersPresent);
  helloPresent.fonts = [...fonts].reverse();
  lettersPresent.fonts = ['ntr'];
  amma.rec.verification.state = 'agent-checked';

  const strict = buildPack(options);
  assert.ok(!strict.manifest.lessonIds.includes(hello.rec.id));
  assert.deepEqual(
    strict.manifest.files.map(({ path }) => path),
    ['fonts/ntr/ntr.woff2', 'fonts/ntr/ofl.txt'],
  );

  const alpha = buildPack({ ...options, mode: 'alpha' });
  assert.ok(alpha.manifest.lessonIds.includes(hello.rec.id));
  assert.deepEqual(
    alpha.manifest.files.map(({ path }) => path),
    fonts.flatMap((id) => [`fonts/${id}/${id}.woff2`, `fonts/${id}/ofl.txt`].sort()),
  );
  const out = tempFolder();
  writePack(out, alpha);
  for (const file of alpha.manifest.files) {
    const bytes = readFileSync(join(out, 'te-core', '1', file.path));
    assert.equal(file.byteLength, bytes.byteLength);
    assert.equal(file.sha256, createHash('sha256').update(bytes).digest('hex'));
    if (file.path.endsWith('.woff2')) assert.equal(bytes.toString('ascii', 0, 4), 'wOF2');
    else assert.match(bytes.toString('utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
  }
});

test('the pack builder refuses a font ID that is not on the lesson font list', () => {
  const corpus = make();
  const step = corpus.lessons[0]?.rec.steps.find((step) => step.kind === 'present');
  assert.ok(step);
  step.fonts = ['../unknown'];
  assert.throws(() => buildPack({ corpus, language: 'te', version: 1 }), /unknown lesson font/);
});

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
  // No lesson that a strict pack keeps can reach the agent-checked item.
  assert.ok(strict.pack.lessons.length > 0);
  for (const lesson of strict.pack.lessons) {
    const refs = [...lesson.new_items, ...lesson.steps.flatMap((s) => stepRefs(corpus, s))];
    assert.ok(!refs.includes(AMMA), lesson.id);
    assert.equal(lesson.draft, false, lesson.id);
  }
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
  const previous = [{ ...build.manifest, lessonIds: ['te-lesson-hello'] }];
  assert.throws(() => checkRelease([build], corpus, previous, false, []), /te-lesson-hello/);
  assert.doesNotThrow(() => checkRelease([build], corpus, previous, false, ['te-lesson-hello']));
  assert.throws(() => checkRelease([build], corpus, previous, false, ['te-other']), /override/);
  assert.throws(() => checkRelease([build], corpus, [], true, [], ['te-core']), /omits/);
});

test('release check needs a previous manifest for each pack that is not new', () => {
  const corpus = make();
  const built = buildPack({ corpus, language: 'te', version: 1 });
  const check = (previous: unknown[], newPacks: string[]) => () =>
    checkRelease([built], corpus, previous, false, [], newPacks);
  assert.throws(check([], []), /no previous manifest for: te-core/);
  assert.doesNotThrow(check([], ['te-core']));
  assert.throws(check([built.manifest], ['te-core']), /new pack must/);
  assert.throws(check([built.manifest], ['hi-core']), /new pack must/);
  assert.throws(check([{ ...built.manifest, sha256: 'x' }], []), /previous manifest is not valid/);
  assert.throws(
    check([built.manifest, { ...built.manifest, packId: 'hi-core', lessonIds: [] }], []),
    /names no current pack: hi-core/,
  );
});

test('release check takes one previous manifest of each mode for a pack', () => {
  const corpus = make();
  const strict = buildPack({ corpus, language: 'te', version: 3 });
  const alpha = buildPack({ corpus, language: 'te', version: 3, mode: 'alpha' });
  const lost = 'te-lesson-lost';
  const earlier = (mode: 'strict' | 'alpha', version: number, lessonIds: string[] = []) => ({
    ...strict.manifest,
    mode,
    version,
    lessonIds,
  });
  const check =
    (built: typeof strict, ...previous: unknown[]) =>
    () =>
      checkRelease([built], corpus, previous, false, []);

  // The version order counts against each manifest, in both modes of the build.
  for (const built of [strict, alpha]) {
    assert.doesNotThrow(check(built, earlier('alpha', 2), earlier('strict', 1)));
    assert.throws(check(built, earlier('alpha', 4), earlier('strict', 1)), /version higher/);
    assert.throws(check(built, earlier('alpha', 2), earlier('strict', 4)), /version higher/);
  }
  // The same version with another mode fails.
  assert.throws(check(strict, earlier('alpha', 3), earlier('strict', 1)), /version higher/);
  assert.throws(check(alpha, earlier('alpha', 2), earlier('strict', 3)), /version higher/);

  // Lesson coverage: only the strict manifest, and only for a strict build.
  assert.throws(
    check(strict, earlier('alpha', 2), earlier('strict', 1, [lost])),
    /omits required lessons: te-lesson-lost/,
  );
  assert.doesNotThrow(check(strict, earlier('alpha', 2, [lost]), earlier('strict', 1)));
  assert.doesNotThrow(check(strict, earlier('alpha', 2, [lost])));
  assert.doesNotThrow(check(alpha, earlier('alpha', 2, [lost]), earlier('strict', 1, [lost])));

  // Two manifests of one mode are a mistake.
  for (const mode of ['strict', 'alpha'] as const) {
    assert.throws(check(strict, earlier(mode, 1), earlier(mode, 2)), /at most one of each mode/);
  }
});

test('notes referenced by kept lessons are present without review metadata', () => {
  const corpus = make();
  const build = buildPack({ corpus, language: 'te', version: 1 });
  assert.ok(build.pack.notes.some((note) => note.id === 'te-note-sister'));
  assert.ok(!JSON.stringify(build.pack.notes).includes('verification'));
});

test('strict refuses a listening step without a shipped clip; alpha keeps it', () => {
  const corpus = runTree(course()).corpus;
  assert.throws(
    () => buildPack({ corpus, language: 'te', version: 1 }),
    /audio quiz.*te-lesson-letters step 2/,
  );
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

test('a verified lesson ships with draft false in both modes', () => {
  const corpus = make();
  for (const mode of ['strict', 'alpha'] as const) {
    const { pack } = buildPack({ corpus, language: 'te', version: 1, mode });
    assert.equal(pack.lessons.find((l) => l.id === 'te-lesson-hello')?.draft, false, mode);
  }
});

test('a unit with no kept lesson leaves the pack and its track', () => {
  const corpus = make();
  for (const id of [AKKA, MMA]) {
    const item = corpus.lexemeById.get(id);
    assert.ok(item);
    item.rec.verification.state = 'agent-checked';
  }
  const { pack } = buildPack({ corpus, language: 'te', version: 1 });
  assert.deepEqual(
    pack.units.map((unit) => unit.id),
    ['te-unit-one'],
  );
  assert.deepEqual(pack.tracks[0]?.units, ['te-unit-one']);
  assert.deepEqual(pack.notes, []);
});

// Lesson spec section 7, test case 3.
test('a screened clip leaves a lesson out of strict, and marks it draft in alpha', () => {
  const corpus = make();
  const item = corpus.lexemeById.get(AMMA);
  assert.ok(item);
  const key = 'a'.repeat(64);
  item.rec.audio = [key];
  const options = { corpus, language: 'te', version: 1, clipStatus: () => 'screened' };
  const strict = buildPack(options);
  const alpha = buildPack({ ...options, mode: 'alpha' });
  assert.ok(!strict.manifest.lessonIds.includes('te-lesson-hello'));
  assert.equal(alpha.pack.lessons.find((l) => l.id === 'te-lesson-hello')?.draft, true);
  assert.deepEqual(alpha.manifest.files, []);
  assert.ok(!alpha.packBytes.includes(key));
});

// Lesson spec section 7, test case 8.
test('promoting the last agent-checked record only clears the draft flag', () => {
  const corpus = make();
  const item = corpus.lexemeById.get(AMMA);
  assert.ok(item);
  const hello = () =>
    buildPack({ corpus, language: 'te', version: 1, mode: 'alpha' }).pack.lessons.find(
      (l) => l.id === 'te-lesson-hello',
    );
  item.rec.verification.state = 'agent-checked';
  const before = hello();
  item.rec.verification.state = 'native-verified';
  assert.equal(before?.draft, true);
  assert.deepEqual(hello(), { ...before, draft: false });
});

// Lesson spec section 7, test case 11. `lessonStates` never gives a draft in strict mode, so the
// guard is tested directly.
test('a strict pack with a draft lesson is refused', () => {
  const lessons = [{ id: 'te-lesson-hello', draft: true }];
  assert.throws(() => assertNoDraft('strict', lessons), /draft lesson: te-lesson-hello/);
  assert.doesNotThrow(() => assertNoDraft('alpha', lessons));
});

test('a note lists only items that ship', () => {
  const corpus = make();
  const note = corpus.notes.find(({ rec }) => rec.id === 'te-note-sister');
  const amma = corpus.lexemeById.get(AMMA);
  assert.ok(note && amma);
  note.rec.items = [AKKA, AMMA];
  // A superseded item ships only as an alias.
  amma.rec.superseded_by = A;
  const { pack } = buildPack({ corpus, language: 'te', version: 1, mode: 'alpha' });
  assert.deepEqual(pack.notes.find((n) => n.id === 'te-note-sister')?.items, [AKKA]);
});
