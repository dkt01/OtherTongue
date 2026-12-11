import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { formatError } from '../src/errors.ts';
import { findUnicodeEscapes, validateContent } from '../src/validate.ts';
import {
  adrExamples,
  repoRoot,
  reviewers,
  schemaDir,
  tags,
  reusedTree,
  tempFolder,
  validTree,
  writeTree,
} from './helpers.ts';
import type { Json } from './helpers.ts';
import { kannuClip } from './audio-helpers.ts';

const KANNU = 'te/lexemes/te-kannu.json';
const TINU = 'te/lexemes/te-tinu.json';
const EXAMPLE = 'te/examples/te-ex-nenu-annam-tinnanu.json';
const KIN = 'te/kin/te-kin-bava-w-eb.json';
const SOURCE = 'te/sources/te-src-seed-body-parts.json';
const LANGUAGE = 'te/language.json';

function run(tree: Map<string, Json | string>) {
  return validateContent({ root: reusedTree(tree), schemaDir }).errors;
}

/** Validate a tree after `edit` changed one file. */
function runEdited(file: string, edit: (rec: Json) => void) {
  const tree = validTree();
  edit(tree.get(file) as Json);
  return run(tree);
}

describe('ADR-0008 section 15 examples', () => {
  it('finds all five example files', () => {
    assert.equal(adrExamples().size, 5);
  });

  it('pass with no error', () => {
    assert.deepEqual(run(validTree()), []);
  });
});

const REQUIRED: Record<string, { file: string; fields: string[] }> = {
  lexeme: {
    file: KANNU,
    fields: [
      'schema_version',
      'type',
      'id',
      'language',
      'script',
      'romanization_iso15919',
      'romanization_casual',
      'gloss_en',
      'part_of_speech',
      'register',
      'verification',
      'revision',
    ],
  },
  example: {
    file: EXAMPLE,
    fields: [
      'schema_version',
      'type',
      'id',
      'language',
      'script',
      'romanization_iso15919',
      'romanization_casual',
      'translation_en',
      'register',
      'verification',
      'revision',
    ],
  },
  'kin-rule': {
    file: KIN,
    fields: [
      'schema_version',
      'type',
      'id',
      'language',
      'paths',
      'speaker',
      'rel_age_to_speaker',
      'terms',
      'basis',
      'verification',
      'revision',
    ],
  },
  source: {
    file: SOURCE,
    fields: ['schema_version', 'type', 'id', 'language', 'source_type', 'title', 'url', 'accessed'],
  },
  language: {
    file: LANGUAGE,
    fields: [
      'schema_version',
      'type',
      'id',
      'language',
      'bcp47',
      'name_en',
      'script_code',
      'canonical_romanization',
    ],
  },
};

describe('missing required fields', () => {
  for (const [type, { file, fields }] of Object.entries(REQUIRED)) {
    for (const field of fields) {
      it(`${type}: missing ${field} gives one error`, () => {
        const errors = runEdited(file, (r) => delete r[field]);
        assert.equal(errors.length, 1, errors.map(formatError).join('\n'));
        assert.equal(errors[0]?.field, field);
        assert.equal(errors[0]?.problem, 'missing required field');
        assert.equal(errors[0]?.file, file);
      });
    }
  }

  it('form: each required field', () => {
    for (const field of ['id', 'kind', 'script', 'romanization_iso15919', 'romanization_casual']) {
      const errors = runEdited(KANNU, (r) => delete (r.forms as Json[])[0]?.[field]);
      assert.equal(errors.length, 1, field);
      assert.equal(errors[0]?.field, `forms[0].${field}`);
    }
  });

  it('verification: each required field', () => {
    for (const field of ['state', 'reviewer', 'promoted_by', 'evidence', 'reopened']) {
      const errors = runEdited(KANNU, (r) => delete (r.verification as Json)[field]);
      assert.equal(errors.length, 1, field);
      assert.equal(errors[0]?.field, `verification.${field}`);
    }
  });

  it('evidence item: each required field', () => {
    for (const field of ['batch', 'item', 'reviewer', 'covers', 'revision']) {
      const errors = runEdited(KANNU, (r) => {
        const ev = (r.verification as { evidence: Json[] }).evidence[0] as Json;
        delete ev[field];
      });
      assert.equal(errors.length, 1, field);
      assert.equal(errors[0]?.field, `verification.evidence[0].${field}`);
    }
  });

  it('evidence for a per-target aspect needs targets', () => {
    const errors = runEdited(KANNU, (r) => {
      delete ((r.verification as { evidence: Json[] }).evidence[0] as Json).targets;
    });
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.field, 'verification.evidence[0].targets');
  });

  it('kin term and citation: required fields', () => {
    let errors = runEdited(KIN, (r) => delete (r.terms as Json[])[0]?.use);
    assert.equal(errors[0]?.field, 'terms[0].use');
    assert.equal(errors.length, 1);
    errors = runEdited(KANNU, (r) => delete (r.sources as Json[])[0]?.source);
    assert.equal(errors[0]?.field, 'sources[0].source');
    assert.equal(errors.length, 1);
  });

  /** A tree that has only the two list files, so that no reference check reports on them. */
  function listsOnly(edit: (lists: { reviewers: Json; tags: Json }) => void) {
    const tree = new Map<string, Json | string>([
      ['reviewers.json', structuredClone(reviewers)],
      ['tags.json', structuredClone(tags)],
    ]);
    edit({ reviewers: tree.get('reviewers.json') as Json, tags: tree.get('tags.json') as Json });
    return run(tree);
  }
  const first = (v: unknown): Json => (v as Json[])[0] as Json;

  for (const field of ['schema_version', 'reviewers']) {
    it(`reviewers.json: missing ${field}`, () => {
      const errors = listsOnly((l) => delete l.reviewers[field]);
      assert.deepEqual(
        errors.map((e) => `${e.file}:${e.field}`),
        [`reviewers.json:${field}`],
      );
    });
  }
  for (const field of ['id', 'kind', 'languages']) {
    it(`reviewers.json: reviewer without ${field}`, () => {
      const errors = listsOnly((l) => delete first(l.reviewers.reviewers)[field]);
      assert.deepEqual(
        errors.map((e) => e.field),
        [`reviewers[0].${field}`],
      );
    });
  }
  for (const field of ['schema_version', 'tags']) {
    it(`tags.json: missing ${field}`, () => {
      const errors = listsOnly((l) => delete l.tags[field]);
      assert.deepEqual(
        errors.map((e) => `${e.file}:${e.field}`),
        [`tags.json:${field}`],
      );
    });
  }
  for (const field of ['id', 'label_en']) {
    it(`tags.json: tag without ${field}`, () => {
      const errors = listsOnly((l) => delete first(l.tags.tags)[field]);
      assert.deepEqual(
        errors.map((e) => e.field),
        [`tags[0].${field}`],
      );
    });
  }

  it('reviewers.json: wrong role kind and bad role ID', () => {
    let errors = listsOnly((l) => (first(l.reviewers.reviewers).kind = 'human'));
    assert.deepEqual(
      errors.map((e) => e.field),
      ['reviewers[0].kind'],
    );
    errors = listsOnly((l) => (first(l.reviewers.reviewers).id = 'Ns_1'));
    assert.deepEqual(
      errors.map((e) => e.field),
      ['reviewers[0].id'],
    );
  });
});

describe('missing fields of reopened items and kin terms', () => {
  const withReopened = (edit: (item: Json) => void) =>
    runEdited(KANNU, (r) => {
      const item: Json = { aspect: 'romanization', targets: ['te-kannu'], revision: 1 };
      edit(item);
      (r.verification as { reopened: Json[] }).reopened = [item];
    });
  for (const field of ['aspect', 'revision', 'targets']) {
    it(`reopened item without ${field}`, () => {
      const errors = withReopened((item) => delete item[field]);
      assert.deepEqual(
        errors.map((e) => e.field),
        [`verification.reopened[0].${field}`],
      );
    });
  }
  it('reopened item with a wrong aspect', () => {
    const errors = withReopened((item) => (item.aspect = 'spelling'));
    assert.equal(errors[0]?.field, 'verification.reopened[0].aspect');
  });
  it('kin term without id', () => {
    const errors = runEdited(KIN, (r) => delete (r.terms as Json[])[0]?.id);
    assert.deepEqual(
      errors.map((e) => e.field),
      ['terms[0].id'],
    );
  });
});

describe('wrong enum values', () => {
  it('register (lexeme, example, form)', () => {
    let errors = runEdited(KANNU, (r) => (r.register = 'casual'));
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.field, 'register');
    assert.match(errors[0]?.problem ?? '', /expected one of: colloquial, neutral/);
    errors = runEdited(EXAMPLE, (r) => (r.register = 'Neutral'));
    assert.deepEqual(
      errors.map((e) => e.field),
      ['register'],
    );
    errors = runEdited(TINU, (r) => (((r.forms as Json[])[0] as Json).register = 'rude'));
    assert.deepEqual(
      errors.map((e) => e.field),
      ['forms[0].register'],
    );
  });

  it('verification state', () => {
    const errors = runEdited(KANNU, (r) => ((r.verification as Json).state = 'verified'));
    assert.equal(errors.length, 1, errors.map(formatError).join('\n'));
    assert.equal(errors[0]?.field, 'verification.state');
  });

  it('part of speech', () => {
    const errors = runEdited(KANNU, (r) => (r.part_of_speech = 'nouns'));
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.field, 'part_of_speech');
    assert.match(errors[0]?.problem ?? '', /noun, pronoun, verb/);
  });

  it('other enums: kind, feature, region, source_type, speaker, use, basis, aspect', () => {
    const cases: [string, (r: Json) => void, string][] = [
      [TINU, (r) => (((r.forms as Json[])[0] as Json).kind = 'past'), 'forms[0].kind'],
      [
        TINU,
        (r) => ((((r.forms as Json[])[0] as Json).features as Json).tense = 'present'),
        'forms[0].features.tense',
      ],
      [KANNU, (r) => (r.regions = ['hyderabad']), 'regions[0]'],
      [SOURCE, (r) => (r.source_type = 'blog'), 'source_type'],
      [KIN, (r) => (r.speaker = 'man'), 'speaker'],
      [KIN, (r) => (r.rel_age_to_speaker = 'elder'), 'rel_age_to_speaker'],
      [KIN, (r) => (((r.terms as Json[])[0] as Json).use = 'call'), 'terms[0].use'],
      [KIN, (r) => (r.basis = 'guess'), 'basis'],
      [
        KANNU,
        (r) => ((((r.verification as Json).evidence as Json[])[0] as Json).covers = ['spelling']),
        'verification.evidence[0].covers[0]',
      ],
      [LANGUAGE, (r) => (r.canonical_romanization = 'itrans'), 'canonical_romanization'],
    ];
    for (const [file, edit, field] of cases) {
      const errors = runEdited(file, edit);
      assert.equal(errors.length, 1, `${field}: ${errors.map(formatError).join('; ')}`);
      assert.equal(errors[0]?.field, field);
    }
  });
});

describe('wrong form feature values', () => {
  const wrong: [string, unknown][] = [
    ['person', '4'],
    ['person', 1],
    ['number', 'dual'],
    ['gender', 'x'],
    ['humanness', 'x'],
    ['clusivity', 'x'],
    ['tense', 'present'],
    ['aspect', 'x'],
    ['mood', 'x'],
    ['polarity', 'x'],
    ['politeness', 'x'],
    ['case', 'x'],
  ];
  for (const [key, value] of wrong) {
    it(`features.${key} = ${JSON.stringify(value)} gives one error`, () => {
      const errors = runEdited(TINU, (r) => {
        (((r.forms as Json[])[0] as Json).features as Json)[key] = value;
      });
      assert.equal(errors.length, 1, errors.map(formatError).join('; '));
      assert.equal(errors[0]?.field, `forms[0].features.${key}`);
    });
  }
  it('an unknown feature key gives one error', () => {
    const errors = runEdited(TINU, (r) => {
      (((r.forms as Json[])[0] as Json).features as Json).tone = 'high';
    });
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.field, 'forms[0].features.tone');
  });
});

describe('review points of PR 46', () => {
  it('language.json is checked with the language schema, whatever its type', () => {
    const errors = runEdited(LANGUAGE, (r) => (r.type = 'lexeme'));
    assert.ok(errors.length >= 1);
    assert.ok(
      errors.some((e) => e.field === 'type'),
      errors.map(formatError).join('; '),
    );
  });

  it('evidence cannot cite an audio row ID', () => {
    const errors = runEdited(KANNU, (r) => {
      ((r.verification as { evidence: Json[] }).evidence[0] as Json).item = 'A1-001';
    });
    assert.ok(errors.some((e) => e.field === 'verification.evidence[0].item'));
  });

  it('an audio key is 64 lower-case hex characters', () => {
    const tree = validTree();
    kannuClip(tree);
    assert.deepEqual(run(tree), []);
    for (const bad of ['a'.repeat(63), 'A'.repeat(64), 'g'.repeat(64), 'clip.mp3']) {
      const errors = runEdited(KANNU, (r) => (r.audio = [bad]));
      assert.equal(errors.length, 1, bad);
      assert.equal(errors[0]?.field, 'audio[0]');
    }
  });

  it('dates reject a month or day that does not exist', () => {
    for (const bad of ['2026-13-45', '2026-00-10', '2026-12-32', '2026-12-00']) {
      assert.equal(runEdited(SOURCE, (r) => (r.accessed = bad)).length, 1, bad);
    }
    for (const bad of ['2026-13', '2026-12-45']) {
      assert.equal(runEdited(SOURCE, (r) => (r.published = bad)).length, 1, bad);
    }
    assert.deepEqual(
      runEdited(SOURCE, (r) => ((r.accessed = '2026-12-31'), (r.published = '2026-02'))),
      [],
    );
  });

  it('a record folder called constructor is a layout error, not a crash', () => {
    const tree = validTree();
    tree.set('te/constructor/x.json', '{}');
    tree.set('te/__proto__/x.json', '{}');
    const errors = run(tree);
    assert.ok(errors.some((e) => e.file === 'te/constructor'));
  });

  it('a symbolic link is a layout error and is not followed', (t) => {
    const root = writeTree(validTree());
    const outside = tempFolder();
    writeFileSync(join(outside, 'secret.json'), '{"password":"x"}\n');
    try {
      symlinkSync(join(outside, 'secret.json'), join(root, 'te', 'lexemes', 'te-link.json'));
      symlinkSync(outside, join(root, 'te', 'kin2'), 'dir');
      symlinkSync(join(outside, 'secret.json'), join(root, 'stray-link.json'));
    } catch {
      t.skip('this system does not allow symbolic links');
      return;
    }
    const errors = validateContent({ root, schemaDir }).errors;
    const files = errors.map((e) => e.file);
    assert.ok(files.includes('te/lexemes/te-link.json'), files.join(', '));
    assert.ok(files.includes('te/kin2'));
    assert.ok(files.includes('stray-link.json'));
    assert.ok(errors.every((e) => !e.problem.includes('password')));
  });

  it('a symbolic language.json is a layout error', (t) => {
    const root = writeTree(validTree());
    const outside = tempFolder();
    writeFileSync(join(outside, 'language.json'), '{"password":"x"}\n');
    try {
      rmSync(join(root, LANGUAGE));
      symlinkSync(join(outside, 'language.json'), join(root, LANGUAGE));
    } catch {
      t.skip('this system does not allow symbolic links');
      return;
    }
    const errors = validateContent({ root, schemaDir }).errors;
    assert.ok(errors.some((e) => e.file === LANGUAGE && /symbolic link/.test(e.problem)));
    assert.ok(errors.every((e) => !e.problem.includes('password')));
  });

  it('a stray JSON file in the content folder is a layout error', () => {
    const tree = validTree();
    tree.set('stray.json', '{}');
    assert.ok(run(tree).some((e) => e.file === 'stray.json'));
  });

  it('printed errors escape control characters', () => {
    const esc = String.fromCharCode(27);
    const text = formatError({
      file: 'a.json',
      id: 'x\n::error::fake',
      field: `f${esc}[31m`,
      problem: `bad ${String.fromCodePoint(0x202e)}text${String.fromCodePoint(0x2028)}`,
    });
    assert.ok(!text.includes('\n'));
    assert.ok(!text.includes(esc));
    assert.ok(!text.includes(String.fromCodePoint(0x202e)));
    assert.ok(!text.includes(String.fromCodePoint(0x2028)));
    assert.match(text, /\\u\{a\}::error::fake/);
    assert.match(text, /\\u\{1b\}/);
  });

  it('ajv is a dev dependency of the private tool', () => {
    const pkg = JSON.parse(
      readFileSync(join(repoRoot, 'packages/content-tools/package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string>; devDependencies: Record<string, string> };
    assert.equal(pkg.dependencies?.ajv, undefined);
    assert.ok(pkg.devDependencies.ajv);
  });
});

describe('other structural checks', () => {
  it('rejects an unknown field, with the field name', () => {
    const errors = runEdited(KANNU, (r) => (r.colour = 'x'));
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.field, 'colour');
  });

  it('rejects wrong types and bad formats', () => {
    assert.equal(runEdited(KANNU, (r) => (r.revision = 0)).length, 1);
    assert.equal(runEdited(KANNU, (r) => (r.gloss_en = [])).length, 1);
    assert.equal(runEdited(KANNU, (r) => (r.id = 'Te Kannu')).length >= 1, true);
    assert.equal(runEdited(KANNU, (r) => (r.audio = ['a'.repeat(64), 'b'.repeat(64)])).length, 1);
    assert.equal(runEdited(KANNU, (r) => (r.questions = ['what'])).length, 1);
    assert.equal(runEdited(SOURCE, (r) => (r.url = 'http://example.org')).length, 1);
    assert.equal(runEdited(SOURCE, (r) => (r.accessed = '5 Dec 2026')).length, 1);
  });

  it('checks the verification state against reviewer and promoted_by', () => {
    const draft = runEdited(TINU, (r) => ((r.verification as Json).reviewer = 'linguist'));
    assert.equal(draft.length, 1);
    assert.equal(draft[0]?.field, 'verification.reviewer');
    const verified = runEdited(KANNU, (r) => ((r.verification as Json).state = 'native-verified'));
    assert.deepEqual(
      verified.map((e) => e.field),
      ['verification.promoted_by'],
    );
  });

  it('kin rule: terms may be empty only for basis open; candidates only for open', () => {
    let errors = runEdited(KIN, (r) => (r.terms = []));
    assert.deepEqual(
      errors.map((e) => e.field),
      ['terms'],
    );
    errors = runEdited(KIN, (r) => {
      r.terms = [];
      r.basis = 'open';
      r.candidates = ['te-bava'];
    });
    assert.deepEqual(errors, []);
    errors = runEdited(KIN, (r) => (r.candidates = ['te-bava']));
    assert.deepEqual(
      errors.map((e) => e.field),
      ['candidates'],
    );
  });

  it('error names the file, the item ID and the field', () => {
    const errors = runEdited(KANNU, (r) => delete r.script);
    assert.equal(
      formatError(errors[0] as never),
      `${KANNU}: te-kannu: script: missing required field`,
    );
  });

  it('rejects a file name that differs from the ID', () => {
    const tree = validTree();
    tree.set('te/lexemes/te-other.json', tree.get(KANNU) as Json);
    tree.delete(KANNU);
    const errors = run(tree);
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.field, 'id');
  });

  it('rejects a record in the wrong folder or with the wrong language', () => {
    const tree = validTree();
    tree.set('te/kin/te-tinu.json', tree.get(TINU) as Json);
    tree.delete(TINU);
    assert.deepEqual(
      run(tree).map((e) => e.field),
      ['type'],
    );
    assert.deepEqual(
      runEdited(KANNU, (r) => (r.language = 'ta')).map((e) => e.field),
      ['language'],
    );
  });

  it('rejects a folder that is not a language folder and not on the skip list', () => {
    const tree = validTree();
    tree.set('tel/lexemes/te-x.json', {});
    const errors = run(tree);
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.file, 'tel');
  });

  it('rejects an unexpected folder or file inside a language folder', () => {
    const tree = validTree();
    tree.set('te/lexems/te-x.json', {});
    tree.set('te/lexemes/readme.txt', 'x');
    assert.deepEqual(
      run(tree)
        .map((e) => e.file)
        .sort(),
      ['te/lexemes/readme.txt', 'te/lexems'],
    );
  });

  it('skips the fixtures, plans, review, seed and schema folders', () => {
    const tree = validTree();
    for (const d of ['fixtures', 'plans', 'review', 'seed', 'schema']) {
      tree.set(`${d}/anything.json`, 'not json at all');
    }
    tree.delete('schema/anything.json');
    assert.deepEqual(run(tree), []);
  });

  it('does not skip the audio folder: the audio rules check it (ADR-0009)', () => {
    const tree = validTree();
    tree.set('audio/anything.json', 'not json at all');
    assert.match(run(tree)[0]?.problem ?? '', /unexpected file/);
  });

  it('rejects a language folder name that is not 2 or 3 letters', () => {
    const tree = validTree();
    tree.set('telu/language.json', {
      ...(tree.get(LANGUAGE) as Json),
      id: 'telu',
      language: 'telu',
    });
    const errors = run(tree);
    assert.ok(errors.some((e) => e.file === 'telu'));
  });

  it('rejects a mixed schema version', () => {
    const errors = runEdited(KANNU, (r) => (r.schema_version = 2));
    const fields = errors.map((e) => e.field);
    assert.deepEqual(fields.sort(), ['schema_version', 'schema_version']);
    assert.ok(errors.some((e) => /mixed schema versions/.test(e.problem)));
  });

  it('rejects invalid JSON, a BOM and escaped non-ASCII characters', () => {
    const tree = validTree();
    tree.set(KANNU, '{ nope');
    tree.set(TINU, '\uFEFF' + JSON.stringify(tree.get(TINU)));
    tree.set(EXAMPLE, JSON.stringify({ ...(tree.get(EXAMPLE) as Json), note: '\u00e9' }));
    tree.set(EXAMPLE, (tree.get(EXAMPLE) as string).replace('\u00e9', '\\u00e9'));
    const problems = run(tree).map((e) => `${e.file}: ${e.problem}`);
    assert.equal(problems.length >= 3, true);
    assert.ok(problems.some((p) => /invalid JSON/.test(p)));
    assert.ok(problems.some((p) => /byte order mark/.test(p)));
    assert.ok(problems.some((p) => /escaped non-ASCII/.test(p)));
  });

  it('findUnicodeEscapes ignores ASCII escapes and escaped backslashes', () => {
    assert.deepEqual(findUnicodeEscapes('"\\u0041 \\n \\\\u00e9"'), []);
    assert.deepEqual(findUnicodeEscapes('"\\u0c15 \\ud83d"'), ['\\u0c15', '\\ud83d']);
  });

  it('passes on an empty content folder', () => {
    assert.deepEqual(run(new Map([['README.md', 'hello']])), []);
  });
});

describe('command line', () => {
  const cli = join(repoRoot, 'packages/content-tools/src/cli.ts');

  it('exits 0 on valid content and 1 with a located error on bad content', () => {
    const ok = spawnSync(process.execPath, [cli, '--root', writeTree(validTree())], {
      encoding: 'utf8',
      env: { ...process.env, NODE_NO_WARNINGS: '1' },
    });
    assert.equal(ok.status, 0, ok.stderr);
    const tree = validTree();
    delete (tree.get(KANNU) as Json).register;
    const bad = spawnSync(process.execPath, [cli, '--root', writeTree(tree)], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(
      bad.stderr,
      /te\/lexemes\/te-kannu\.json: te-kannu: register: missing required field/,
    );
  });

  it('validates the real content folder', () => {
    const real = spawnSync(process.execPath, [cli], { encoding: 'utf8' });
    assert.equal(real.status, 0, real.stderr);
  });

  it('exits 2 on an unknown argument', () => {
    const r = spawnSync(process.execPath, [cli, '--nope'], { encoding: 'utf8' });
    assert.equal(r.status, 2);
  });
});
