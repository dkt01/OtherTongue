// The review portal JSON Schemas (docs/specs/review-portal.md section 11.3) take the
// valid examples and refuse each invalid fixture. Each invalid file changes one
// field of a valid example, so its failure comes from that change.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const SCHEMAS = join(ROOT, 'content/schema/review/v1');
const FIXTURES = join(ROOT, 'content/fixtures/review-portal');

// Ajv ships CommonJS. Under Node ESM the default import is the class itself.
const AjvClass = Ajv2020 as unknown as typeof Ajv2020.default;
const ajv = new AjvClass({ allErrors: true, strict: true, strictRequired: false });
for (const f of ['review-set.json', 'review-export.json']) {
  ajv.addSchema(JSON.parse(readFileSync(join(SCHEMAS, f), 'utf8')) as object);
}
const read = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'));
const validator = (kind: string) => {
  const v = ajv.getSchema(`${kind}.json`);
  assert.ok(v, `${kind}.json compiles`);
  return v;
};

describe('review portal schemas', () => {
  for (const kind of ['review-set', 'review-export']) {
    it(`${kind}.example.json passes`, () => {
      const v = validator(kind);
      assert.ok(v(read(join(FIXTURES, `${kind}.example.json`))), JSON.stringify(v.errors));
    });

    const invalid = readdirSync(join(FIXTURES, 'invalid')).filter(
      (n) => n.startsWith(`${kind}.`) && n.endsWith('.json'),
    );
    it(`has invalid ${kind} fixtures`, () => assert.ok(invalid.length > 0));
    for (const name of invalid) {
      it(`refuses invalid/${name}`, () => {
        assert.equal(validator(kind)(read(join(FIXTURES, 'invalid', name))), false);
      });
    }
  }
});
