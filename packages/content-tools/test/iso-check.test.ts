import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FILES, lines, rec, runWith } from './helpers.ts';
import type { Json } from './helpers.ts';

const { kannu, example } = FILES;

const isoErrors = (errors: string[]) => errors.filter((l) => /ISO 15919 form of script/.test(l));

describe('check 5: ISO 15919 form against the script', () => {
  it('gives no error for a correct form', () => {
    const r = runWith(() => {});
    assert.deepEqual(isoErrors(lines(r.errors)), []);
  });

  it('gives one error for a wrong form of a lexeme', () => {
    const r = runWith((t) => {
      rec(t, kannu).romanization_iso15919 = 'kanu';
    });
    const found = isoErrors(lines(r.errors));
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0] as string, /romanization_iso15919: must be "kannu"/);
    assert.match(found[0] as string, /it is "kanu"/);
  });

  it('gives an error for a wrong form of an example', () => {
    const r = runWith((t) => {
      rec(t, example).romanization_iso15919 = 'x';
    });
    assert.equal(isoErrors(lines(r.errors)).length, 1);
  });

  it('gives an error for a wrong form of a form', () => {
    const r = runWith((t) => {
      ((rec(t, kannu).forms as Json[])[0] as Json).romanization_iso15919 = 'kalu';
    });
    const found = isoErrors(lines(r.errors));
    assert.ok(
      found.some((l) => /forms\[0\]\.romanization_iso15919/.test(l)),
      found.join('\n'),
    );
  });

  it('does not check a digit item, whose form is the number word', () => {
    const r = runWith((t) => {
      const k = rec(t, kannu);
      k.script = '౧';
      k.romanization_iso15919 = 'okaṭi';
    });
    assert.deepEqual(isoErrors(lines(r.errors)), []);
  });
});
