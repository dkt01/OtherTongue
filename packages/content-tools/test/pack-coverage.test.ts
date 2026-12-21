/** The audio coverage script: the counts, the exit code and the arguments. No test uses the network. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { aboveNoAudioLimit, audioSlots, buildPack, lessonSlots } from '../src/pack/build.ts';
import { coverageOf, exitCodeOf, formatCoverage, parseArgs } from '../src/pack/coverage-cli.ts';
import type { PackLexeme } from '../src/pack/format.ts';
import { validateContent } from '../src/validate.ts';
import { AMMA, course } from './course.ts';
import { schemaDir, writeTree } from './helpers.ts';

function built() {
  const root = writeTree(course());
  const { corpus } = validateContent({ root, schemaDir });
  const { pack } = buildPack({ corpus, language: 'te', version: 1, mode: 'alpha' });
  return { corpus, pack };
}

const lexemes = (pack: ReturnType<typeof built>['pack']) =>
  pack.items.filter((item): item is PackLexeme => item.type === 'lexeme');

const reportOf = ({ lesson }: ReturnType<typeof coverageOf>) => ({
  lesson,
  dictionary: lesson,
  states: {},
  bad: 0,
  rejected: 0,
});

describe('audio coverage counts', () => {
  test('a pack with no clip has every lesson item without audio', () => {
    const { corpus, pack } = built();
    const { lesson, units, items } = coverageOf(corpus, pack);
    assert.ok(lesson.total > 0);
    assert.equal(lesson.missing, lesson.total);
    assert.ok(units.length > 0);
    assert.ok(items.every((item) => item.clip === 'no key' || item.clip === 'no entry'));
    assert.equal(units.reduce((sum, u) => sum + u.total, 0) >= lesson.total, true);
  });

  test('an item with a clip is approved, and the first lesson that uses it is kept', () => {
    const { corpus, pack } = built();
    const amma = lexemes(pack).find((item) => item.id === AMMA)!;
    amma.audio = 'audio/x.webm';
    const row = coverageOf(corpus, pack).items.find((item) => item.id === AMMA)!;
    assert.equal(row.clip, 'approved');
    const slots = audioSlots(pack.items);
    const first = pack.lessons.find((l) =>
      lessonSlots(corpus, slots, [l]).some((s) => s.id === AMMA),
    );
    assert.ok(first);
    assert.equal(row.lesson, first.id);
  });

  test('a manifest entry that is not approved shows its status, and a missing one shows no entry', () => {
    const { corpus, pack } = built();
    const holder = corpus.lexemeById.get(AMMA)!.rec;
    holder.audio = ['key-screened', 'key-missing'];
    const entries = new Map([['key-screened', { entry: { status: 'screened' } }]]);
    const row = coverageOf(corpus, pack, entries as never).items.find((i) => i.id === AMMA)!;
    assert.equal(row.clip, 'screened, no entry');
    holder.audio = [];
    assert.equal(coverageOf(corpus, pack).items.find((i) => i.id === AMMA)!.clip, 'no key');
  });

  test('an empty unit has 0 of 0, and an item in no lesson is dictionary only', () => {
    const { corpus, pack } = built();
    pack.units.push({ ...pack.units[0]!, id: 'te-unit-empty', lessons: [] });
    const extra = { ...lexemes(pack)[0]!, id: 'te-extra' };
    pack.items.push(extra);
    const coverage = coverageOf(corpus, pack);
    assert.deepEqual(
      coverage.units.find((u) => u.id === 'te-unit-empty'),
      { id: 'te-unit-empty', total: 0, missing: 0 },
    );
    const row = coverage.items.find((i) => i.id === 'te-extra')!;
    assert.equal(row.lesson, undefined);
    const text = formatCoverage('te-core', reportOf(coverage), coverage, true);
    assert.match(text, /te-extra\tlexeme\tdictionary only\t/);
    assert.match(text, /te-unit-empty: 0 of 0 \(0\.0 %\)/);
  });

  test('items are listed only with --items', () => {
    const { corpus, pack } = built();
    const coverage = coverageOf(corpus, pack);
    const report = reportOf(coverage);
    assert.doesNotMatch(formatCoverage('te-core', report, coverage, false), /\tlexeme\t/);
    assert.match(formatCoverage('te-core', report, coverage, true), /\tlexeme\t/);
  });
});

describe('audio coverage limit and exit code', () => {
  test('exactly 5 % is not above the limit, and just above it is', () => {
    assert.equal(aboveNoAudioLimit({ missing: 1, total: 20 }), false);
    assert.equal(aboveNoAudioLimit({ missing: 2, total: 40 }), false);
    assert.equal(aboveNoAudioLimit({ missing: 1, total: 19 }), true);
    assert.equal(aboveNoAudioLimit({ missing: 3, total: 59 }), true);
    assert.equal(aboveNoAudioLimit({ missing: 0, total: 0 }), false);
  });

  test('strict mode exits 1 above the limit of the whole pack, alpha mode never', () => {
    const above = { missing: 2, total: 20 };
    const within = { missing: 1, total: 20 };
    assert.equal(exitCodeOf('strict', above, undefined), 1);
    assert.equal(exitCodeOf('strict', within, undefined), 0);
    assert.equal(exitCodeOf('alpha', above, undefined), 0);
    assert.equal(exitCodeOf('strict', within, 'a dialogue line has no audio'), 1);
    assert.equal(exitCodeOf('alpha', within, 'a dialogue line has no audio'), 0);
  });

  test('a unit above 5 % is information: the pack decides the exit code', () => {
    const { corpus, pack } = built();
    const { units } = coverageOf(corpus, pack);
    assert.ok(units.some(aboveNoAudioLimit));
    assert.equal(exitCodeOf('strict', { missing: 1, total: 20 }, undefined), 0);
  });
});

describe('audio coverage arguments', () => {
  const root = 'content-folder';
  test('the defaults are alpha mode and no item list', () => {
    const args = parseArgs([], root);
    assert.deepEqual(args, { mode: 'alpha', root, items: false });
  });

  test('the flags are read', () => {
    const args = parseArgs(['--mode', 'strict', '--items', '--root', 'x'], root);
    assert.ok(!('error' in args));
    assert.equal(args.mode, 'strict');
    assert.equal(args.items, true);
    assert.match(args.root, /x$/);
  });

  test('a bad argument is named', () => {
    assert.deepEqual(parseArgs(['--nope'], root), { error: 'unknown argument: --nope' });
    assert.match((parseArgs(['--mode', 'x'], root) as { error: string }).error, /--mode needs/);
    assert.match((parseArgs(['--root'], root) as { error: string }).error, /--root needs/);
  });

  test('the program exits 2 on a bad flag and names it', () => {
    const cli = join(fileURLToPath(import.meta.url), '../../src/pack/coverage-cli.ts');
    const result = spawnSync(process.execPath, [cli, '--nope'], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /unknown argument: --nope/);
    assert.match(result.stderr, /Usage:/);
  });
});
