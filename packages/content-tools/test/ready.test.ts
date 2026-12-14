/** The list of items that are ready for `native-verified` (ADR-0008 section 14). */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { formatReady, notReadyReasons } from '../src/ready.ts';
import { FILES, makeKannuVerified, makeTinuShip, runWith } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

/** te-kannu with all the evidence of a verified item, and still `agent-checked`. */
function checkedKannu(tree: Tree): Json {
  const kannu = makeKannuVerified(tree);
  Object.assign(kannu.verification as Json, {
    state: 'agent-checked',
    reviewer: 'linguist',
    promoted_by: null,
  });
  return kannu;
}

const ids = (result: ReturnType<typeof runWith>) => result.ready.map((item) => item.id);

describe('ready for native-verified', () => {
  test('an item that meets every rule is listed, and one that does not is not, with the reason', () => {
    const result = runWith(checkedKannu);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(ids(result), ['te-kannu']);
    assert.equal(
      formatReady(result.ready),
      'Ready for native-verified: 1\n  te-kannu (lexeme, agent-checked)',
    );
    const bava = result.corpus.lexemeById.get('te-bava')!.rec;
    assert.deepEqual(notReadyReasons(bava, result.corpus), [
      'no evidence covers script',
      'no evidence covers meaning',
      'no evidence covers register',
      'no evidence covers romanization for te-bava',
      'no evidence from a native speaker',
    ]);
  });

  test('an open question, a verified state and a superseded record are not listed', () => {
    const open = runWith((tree) => Object.assign(checkedKannu(tree), { questions: ['pending-x'] }));
    assert.deepEqual(open.errors, []);
    assert.deepEqual(ids(open), []);
    const verified = runWith((tree) => void makeKannuVerified(tree));
    assert.deepEqual(verified.errors, []);
    assert.deepEqual(ids(verified), []);
    // The target of `superseded_by` ships, so that only the superseded filter leaves it out.
    const superseded = runWith((tree) => {
      makeTinuShip(tree);
      Object.assign(checkedKannu(tree), { superseded_by: 'te-tinu' });
    });
    assert.deepEqual(superseded.errors, []);
    assert.deepEqual(ids(superseded), []);
  });

  test('an item with an error on its evidence is not listed', () => {
    const result = runWith((tree) => {
      const kannu = checkedKannu(tree);
      (kannu.verification as { evidence: Json[] }).evidence[0]!.item = 'Z9';
    });
    assert.ok(result.errors.length > 0);
    assert.deepEqual(ids(result), []);
  });

  test('a kin rule needs verified terms and no provisional prefix', () => {
    const result = runWith(() => {});
    const rule = result.corpus.kinRules.find((x) => x.file === FILES.kin)!.rec;
    const reasons = notReadyReasons(rule, result.corpus);
    assert.ok(reasons.includes('kin term te-bava is draft'), reasons.join('\n'));
    assert.ok(reasons.includes('the path "W.eB" has a provisional prefix'), reasons.join('\n'));
  });

  test('an empty list prints (none)', () => {
    assert.equal(formatReady([]), 'Ready for native-verified: (none)');
  });
});
