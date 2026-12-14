// A fixture pair for each row of the table in ADR-0015 section 2: the old document below, and a
// copy with one change. These tests need `oasdiff` on PATH, so `npm test` does not run them.
// Run them: npm run test:api-contract (docs/building.md, "API contract check").
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { breakingChanges, line, notAccepted, withoutReplacedPrefixes } from './api-contract.mjs';

// The shapes that utoipa makes: OpenAPI 3.1, `$ref` components and `type` arrays.
const text = { type: 'string' };
const json = (name) => ({
  'application/json': { schema: { $ref: `#/components/schemas/${name}` } },
});
const response = (description, name) => ({ description, content: json(name) });
const id = { name: 'id', in: 'path', required: true, schema: text };
const old = {
  openapi: '3.1.0',
  info: { title: 'fixture', version: '0.1.0' },
  paths: {
    '/api/health': { get: { responses: { 200: response('ok', 'Result') } } },
    '/api/v1/things/{id}': {
      put: {
        parameters: [id, { name: 'filter', in: 'query', required: false, schema: text }],
        requestBody: { required: true, content: json('Body') },
        responses: {
          200: response('ok', 'Result'),
          401: response('`unauthenticated`', 'ErrorBody'),
        },
      },
      get: { parameters: [id], responses: { 200: response('ok', 'Result') } },
    },
    '/api/v1/other': { get: { responses: { 200: response('ok', 'Result') } } },
  },
  components: {
    schemas: {
      Body: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', maxLength: 100 },
          note: { type: ['string', 'null'] },
          count: { type: 'integer', format: 'int64' },
          kind: { $ref: '#/components/schemas/Kind' },
        },
      },
      Result: {
        type: 'object',
        required: ['id', 'state'],
        properties: {
          id: text,
          state: { $ref: '#/components/schemas/State' },
          extra: { type: ['string', 'null'] },
          size: { type: 'integer' },
        },
      },
      ErrorBody: { type: 'object', required: ['error'], properties: { error: text } },
      Kind: { type: 'string', enum: ['a', 'b'] },
      State: { type: 'string', enum: ['on', 'off'] },
    },
  },
};

const things = (document) => document.paths['/api/v1/things/{id}'];
const schemas = (document) => document.components.schemas;
const rename = (object, from, to) => {
  object[to] = object[from];
  delete object[from];
};
const changed = (change, document = old) => {
  const copy = structuredClone(document);
  change(copy);
  return copy;
};
const found = (change) => breakingChanges(old, changed(change)).map((c) => c.id);

// Each key is a row of the "Breaking" column. Each entry: a name, the change, and a rule that
// oasdiff must report for it.
const BREAKING = {
  'remove or rename a path, a method, a field or an enum value': [
    [
      'remove a path',
      (d) => delete d.paths['/api/v1/other'],
      'api-path-removed-without-deprecation',
    ],
    [
      'rename a path',
      (d) => rename(d.paths, '/api/v1/other', '/api/v1/another'),
      'api-path-removed-without-deprecation',
    ],
    [
      'remove a deprecated path',
      (d) => delete d.paths['/api/v1/other'],
      'api-path-removed-with-deprecation',
      (d) => (d.paths['/api/v1/other'].get.deprecated = true),
    ],
    ['remove a method', (d) => delete things(d).get, 'api-removed-without-deprecation'],
    ['rename a method', (d) => rename(things(d), 'put', 'post'), 'api-removed-without-deprecation'],
    [
      'remove a query parameter',
      (d) => things(d).put.parameters.pop(),
      'request-parameter-removed',
    ],
    [
      'remove a request field',
      (d) => delete schemas(d).Body.properties.note,
      'request-property-removed',
    ],
    [
      'rename a request field',
      (d) => rename(schemas(d).Body.properties, 'note', 'memo'),
      'request-property-removed',
    ],
    [
      'remove a required response field',
      (d) => {
        delete schemas(d).Result.properties.id;
        schemas(d).Result.required = ['state'];
      },
      'response-required-property-removed',
    ],
    [
      'remove an optional response field',
      (d) => delete schemas(d).Result.properties.extra,
      'response-optional-property-removed',
    ],
    [
      'remove a request enum value',
      (d) => schemas(d).Kind.enum.pop(),
      'request-property-enum-value-removed',
    ],
    [
      'remove a response enum value',
      (d) => schemas(d).State.enum.pop(),
      'response-property-enum-value-removed',
    ],
  ],
  'change a type, a unit or a meaning': [
    [
      'change a request type',
      (d) => (schemas(d).Body.properties.count = text),
      'request-property-type-changed',
    ],
    [
      'change a response type',
      (d) => (schemas(d).Result.properties.size = text),
      'response-property-type-changed',
    ],
    [
      'change a number format',
      (d) => (schemas(d).Body.properties.count.format = 'int32'),
      'request-property-type-changed',
    ],
    [
      'let a response field be null',
      (d) => (schemas(d).Result.properties.id = { type: ['string', 'null'] }),
      'response-property-became-nullable',
    ],
    [
      'stop requiring a response field',
      (d) => (schemas(d).Result.required = ['state']),
      'response-property-became-optional',
    ],
  ],
  'make an optional request field required, or add a required request field': [
    [
      'make a request field required',
      (d) => schemas(d).Body.required.push('note'),
      'request-property-became-required',
    ],
    [
      'add a required request field',
      (d) => {
        schemas(d).Body.properties.must = text;
        schemas(d).Body.required.push('must');
      },
      'new-required-request-property',
    ],
    [
      'add a required parameter',
      (d) =>
        things(d).put.parameters.push({ name: 'r', in: 'query', required: true, schema: text }),
      'new-required-request-parameter',
    ],
  ],
  'reject input that was valid': [
    [
      'lower a maximum length',
      (d) => (schemas(d).Body.properties.name.maxLength = 10),
      'request-property-max-length-decreased',
    ],
    [
      'add a minimum length',
      (d) => (schemas(d).Body.properties.name.minLength = 2),
      'request-property-min-length-set',
    ],
    [
      'add a pattern',
      (d) => (schemas(d).Body.properties.name.pattern = '^a'),
      'request-property-pattern-added',
    ],
    [
      'stop accepting null',
      (d) => (schemas(d).Body.properties.note = text),
      'request-property-became-not-nullable',
    ],
    [
      'require a session',
      (d) => (things(d).put.security = [{ session_cookie: [] }]),
      'api-security-anonymous-access-removed',
    ],
  ],
  'change the status or the error code for an existing case': [
    [
      'replace the success status',
      (d) => rename(things(d).put.responses, '200', '201'),
      'response-success-status-removed',
    ],
    [
      'add a second success status',
      (d) => (things(d).put.responses[202] = response('later', 'Result')),
      'response-success-status-added',
    ],
    [
      'replace an error status',
      (d) => rename(things(d).put.responses, '401', '403'),
      'response-non-success-status-added',
    ],
  ],
  'add an error code or a 4xx status to an existing path': [
    [
      'add a 4xx status',
      (d) => (things(d).put.responses[409] = response('`conflict`', 'ErrorBody')),
      'response-non-success-status-added',
    ],
  ],
  'add an enum value to a response': [
    [
      'add a response enum value',
      (d) => schemas(d).State.enum.push('idle'),
      'response-property-enum-value-added',
    ],
  ],
};

for (const [row, pairs] of Object.entries(BREAKING)) {
  describe(`breaking: ${row}`, () => {
    for (const [name, change, rule, before] of pairs) {
      test(name, () => {
        const base = before ? changed(before) : old;
        const rules = breakingChanges(base, changed(change, base)).map((c) => c.id);
        assert.ok(rules.includes(rule), `${rule} is not in [${rules}]`);
      });
    }
  });
}

describe('not breaking', () => {
  const pairs = {
    'no change': () => {},
    'add a path': (d) =>
      (d.paths['/api/v1/new'] = {
        get: {
          responses: { 200: response('ok', 'Result'), 409: response('`conflict`', 'ErrorBody') },
        },
      }),
    'add a method': (d) =>
      (things(d).delete = { parameters: [id], responses: { 204: { description: 'gone' } } }),
    'add an optional request field': (d) => (schemas(d).Body.properties.more = text),
    'add a response field': (d) => {
      schemas(d).Result.properties.more = text;
      schemas(d).Result.required.push('more');
    },
    'add a 5xx status': (d) =>
      (things(d).put.responses[503] = response('`unavailable`', 'ErrorBody')),
    'accept a new request enum value': (d) => schemas(d).Kind.enum.push('c'),
    'raise a maximum length': (d) => (schemas(d).Body.properties.name.maxLength = 200),
  };
  for (const [name, change] of Object.entries(pairs)) {
    test(name, () => assert.deepEqual(found(change), []));
  }
});

// The document does not hold these, so architect-backend checks them in review. If one of these
// tests fails, oasdiff sees the change now: move the pair to BREAKING.
describe('breaking, but not visible to the check', () => {
  const pairs = {
    'change a unit or a meaning': (d) =>
      (schemas(d).Result.properties.size.description = 'Now in kilobytes, not bytes'),
    'change or add an error code under the same status': (d) =>
      (things(d).put.responses[401].description = '`unauthenticated` or `session_expired`'),
    'reject unknown request fields': (d) => (schemas(d).Body.additionalProperties = false),
  };
  for (const [name, change] of Object.entries(pairs)) {
    test(name, () => assert.deepEqual(found(change), []));
  }
});

describe('a new prefix', () => {
  const toV2 = (d) => {
    rename(d.paths, '/api/v1/things/{id}', '/api/v2/things/{id}');
    rename(d.paths, '/api/v1/other', '/api/v2/other');
  };

  test('is not checked against the old one', () => {
    assert.deepEqual(found(toV2), []);
  });

  test('does not hide a change to an unversioned path', () => {
    const rules = found((d) => {
      toV2(d);
      delete d.paths['/api/health'];
    });
    assert.deepEqual(rules, ['api-path-removed-without-deprecation']);
  });

  test('does not hide a change to the old prefix while the document still has it', () => {
    const rules = found((d) => {
      d.paths['/api/v2/other'] = structuredClone(d.paths['/api/v1/other']);
      delete d.paths['/api/v1/things/{id}'].get;
    });
    assert.deepEqual(rules, ['api-removed-without-deprecation']);
  });

  test('keeps every old path when the prefix does not change', () => {
    assert.deepEqual(withoutReplacedPrefixes(old, old), old);
  });
});

describe('accepted list', () => {
  const lines = breakingChanges(
    old,
    changed((d) => delete things(d).get),
  ).map(line);

  test('accepts only a whole line', () => {
    assert.deepEqual(notAccepted(lines, `# why\r\n${lines[0]}\r\n`), []);
    assert.deepEqual(notAccepted(lines, `# ${lines[0]}\n`), lines);
    assert.deepEqual(notAccepted(lines, lines[0].slice(0, -1)), lines);
    assert.deepEqual(notAccepted(lines, ''), lines);
  });
});

describe('command', () => {
  const run = (oldDocument, newDocument) => {
    const folder = mkdtempSync(join(tmpdir(), 'api-contract-test-'));
    try {
      const files = [oldDocument, newDocument].map((document, index) => {
        const file = join(folder, `${index}.json`);
        writeFileSync(file, JSON.stringify(document));
        return file;
      });
      const script = fileURLToPath(new URL('api-contract.mjs', import.meta.url));
      return spawnSync(process.execPath, [script, ...files], { encoding: 'utf8' });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  };

  test('exits 0 with no breaking change', () => {
    assert.equal(run(old, old).status, 0);
  });

  test('exits 1 and names the change', () => {
    const result = run(
      old,
      changed((d) => delete things(d).get),
    );
    assert.equal(result.status, 1);
    assert.match(result.stdout, /GET \/api\/v1\/things\/\{id\}: .*\[api-removed-without/);
  });

  // A wrong or empty document must not pass as "no change".
  test('exits 2 when a document has no paths', () => {
    assert.equal(run(old, { openapi: '3.1.0' }).status, 2);
    assert.equal(run({}, old).status, 2);
  });
});
