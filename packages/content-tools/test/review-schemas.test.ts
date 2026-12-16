// The review portal JSON Schemas (docs/specs/review-portal.md section 11.3) take the
// valid examples and refuse each invalid case. A case applies its changes to a copy of
// the example, and the test checks the keyword and the path of the error. So a later
// schema change cannot make a case fail for another reason while the test stays green.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { newAjv } from '../src/schemas.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const SCHEMAS = join(ROOT, 'content/schema/review/v1');
const FIXTURES = join(ROOT, 'content/fixtures/review-portal');

interface Change {
  pointer: string;
  value?: unknown;
  remove?: true;
}
interface Case {
  name: string;
  about: string;
  changes: Change[];
  keyword: string;
  error_path: string;
}

const ajv = newAjv();
for (const f of ['review-set.json', 'review-export.json', 'review-audio-set.json']) {
  ajv.addSchema(JSON.parse(readFileSync(join(SCHEMAS, f), 'utf8')) as object);
}
const read = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'));
const validator = (kind: string) => {
  const v = ajv.getSchema(`${kind}.json`);
  assert.ok(v, `${kind}.json compiles`);
  return v;
};

/** Set the value at a JSON Pointer, or remove it. The parent must exist. */
function apply(doc: unknown, change: Change): void {
  const tokens = change.pointer
    .split('/')
    .slice(1)
    .map((t) => t.replaceAll('~1', '/').replaceAll('~0', '~'));
  const last = tokens.pop();
  assert.ok(last !== undefined, `pointer ${change.pointer} names a field`);
  let parent = doc as Record<string, unknown>;
  for (const t of tokens) {
    assert.ok(t in parent, `pointer ${change.pointer} exists in the example`);
    parent = parent[t] as Record<string, unknown>;
  }
  assert.equal(change.remove === true, !('value' in change), 'a change has value or remove');
  if (Array.isArray(parent)) {
    const i = Number(last);
    assert.ok(Number.isInteger(i) && i >= 0 && i <= parent.length, `index ${last} fits`);
    if (change.remove) parent.splice(i, 1);
    else parent[i] = structuredClone(change.value);
  } else if (change.remove) {
    assert.ok(last in parent, `pointer ${change.pointer} exists in the example`);
    delete parent[last];
  } else {
    parent[last] = structuredClone(change.value);
  }
}

describe('review portal schemas', () => {
  // Each fixture name, and the schema that it uses.
  for (const [kind, schema] of [
    ['review-set', 'review-set'],
    ['review-export', 'review-export'],
    ['audio-review-export', 'review-export'],
    ['audio-review-set', 'review-audio-set'],
  ] as const) {
    const example = read(join(FIXTURES, `${kind}.example.json`));

    it(`${kind}.example.json passes`, () => {
      const v = validator(schema);
      assert.ok(v(example), JSON.stringify(v.errors));
    });

    const { cases } = read(join(FIXTURES, 'invalid', `${kind}.cases.json`)) as { cases: Case[] };
    it(`has invalid ${kind} cases with unique names`, () => {
      assert.ok(cases.length > 0);
      assert.equal(new Set(cases.map((c) => c.name)).size, cases.length);
    });
    for (const c of cases) {
      it(`refuses ${kind} case ${c.name}: ${c.about}`, () => {
        const doc = structuredClone(example);
        for (const change of c.changes) apply(doc, change);
        const v = validator(schema);
        assert.equal(v(doc), false);
        const found = (v.errors ?? []).map((e) => `${e.keyword} at "${e.instancePath}"`);
        assert.ok(
          found.includes(`${c.keyword} at "${c.error_path}"`),
          `expected ${c.keyword} at "${c.error_path}", got: ${found.join('; ')}`,
        );
      });
    }
  }
});
