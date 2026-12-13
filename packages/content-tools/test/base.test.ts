import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { isContentChange } from '../src/content-change.ts';
import { validateContent } from '../src/validate.ts';
import { assertOneError, compare, git, repoWith, writeContent } from './base-helpers.ts';
import {
  cloneLexeme,
  FILES,
  lines,
  makeKannuVerified,
  makeTinuShip,
  rec,
  repoRoot,
  schemaDir,
  tempFolder,
  validTree,
  writeTree,
} from './helpers.ts';
import type { Json, Tree } from './helpers.ts';
import { addClip, makeClip } from './audio-helpers.ts';

const verification = (r: Json) => r.verification as Record<string, unknown>;
const forms = (r: Json) => r.forms as Json[];
const KEY = 'a'.repeat(64);

describe('content change (change rule 1)', () => {
  const base: Json = {
    id: 'te-a',
    gloss_en: ['a'],
    revision: 1,
    forms: [
      { id: 'te-a-x', script: 'x' },
      { id: 'te-a-y', script: 'y' },
    ],
  };
  const head = (change: Json) => ({ ...structuredClone(base), ...change });

  test('the excluded pointers are not a content change', () => {
    const next = head({
      revision: 2,
      verification: { state: 'draft' },
      audio: [KEY],
      tts_text: 'a',
      forms: [
        { id: 'te-a-x', script: 'x', audio: [KEY] },
        { id: 'te-a-y', script: 'y', tts_text: 'y' },
      ],
    });
    assert.equal(isContentChange(base, next), false);
  });

  test('forms in another order and keys in another order are not a content change', () => {
    const next = {
      forms: [
        { script: 'y', id: 'te-a-y' },
        { script: 'x', id: 'te-a-x' },
      ],
      revision: 1,
      gloss_en: ['a'],
      id: 'te-a',
    };
    assert.equal(isContentChange(base, next), false);
  });

  test('a changed, added or removed field or form is a content change', () => {
    assert.equal(isContentChange(base, head({ gloss_en: ['b'] })), true);
    assert.equal(isContentChange(base, head({ note: 'n' })), true);
    assert.equal(isContentChange(base, head({ forms: [{ id: 'te-a-x', script: 'x' }] })), true);
    const edited = [
      { id: 'te-a-x', script: 'y' },
      { id: 'te-a-y', script: 'y' },
    ];
    assert.equal(isContentChange(base, head({ forms: edited })), true);
  });

  test('the order of other arrays counts', () => {
    const two = head({ gloss_en: ['a', 'b'] });
    assert.equal(isContentChange(two, head({ gloss_en: ['b', 'a'] })), true);
  });
});

describe('revision (change rule 2)', () => {
  test('an unchanged tree has no error', () => {
    const result = compare(() => {});
    assert.deepEqual(result.errorLines, []);
    assert.match(result.baseCommit ?? '', /^[0-9a-f]{40,64}$/);
  });

  test('forms reordered only need no new revision', () => {
    const result = compare((head) => {
      forms(rec(head, FILES.kannu)).reverse();
    });
    assert.deepEqual(result.errorLines, []);
  });

  test('a change of format only needs no new revision', () => {
    const result = compare((head) => {
      const entries = Object.entries(rec(head, FILES.kannu)).reverse();
      head.set(FILES.kannu, JSON.stringify(Object.fromEntries(entries)));
    });
    assert.deepEqual(result.errorLines, []);
  });

  test('audio changed only needs no new revision', () => {
    const result = compare((head) => {
      const kannu = rec(head, FILES.kannu);
      const form = forms(kannu)[0] as Json;
      addClip(head, makeClip(String(kannu.script)), [FILES.kannu]);
      form.audio = [addClip(head, makeClip(String(form.script))).id];
    });
    assert.deepEqual(result.errorLines, []);
  });

  test('a content change with no new revision is an error', () => {
    const result = compare((head) => {
      rec(head, FILES.kannu).note = 'changed';
    });
    assertOneError(result.errorLines, /te-kannu: revision: .*must be 2 \(base 1 \+ 1\), not 1/);
  });

  test('a content change with the next revision passes, and a skipped number does not', () => {
    const edit = (revision: number) => (head: Tree) => {
      Object.assign(rec(head, FILES.kannu), { note: 'changed', revision });
    };
    assert.deepEqual(compare(edit(2)).errorLines, []);
    assertOneError(compare(edit(3)).errorLines, /revision: .*must be 2/);
  });

  test('a new revision with no content change is an error', () => {
    const result = compare((head) => {
      rec(head, FILES.kannu).revision = 2;
    });
    assertOneError(result.errorLines, /did not change, so revision must stay 1, not 2/);
  });

  test('a new file starts at revision 1', () => {
    const add = (revision: number) => (head: Tree) => {
      const file = cloneLexeme(head, 'te-bava', 'te-bava-two');
      rec(head, file).revision = revision;
    };
    assert.deepEqual(compare(add(1)).errorLines, []);
    assertOneError(
      compare(add(2)).errorLines,
      /te-bava-two: revision: a new file starts at revision 1, not 2/,
    );
  });

  test('source and language records have no revision and are skipped', () => {
    const result = compare((head) => {
      rec(head, FILES.source).title = 'Another title';
      rec(head, FILES.language).name_en = 'Telugu language';
    });
    assert.deepEqual(result.errorLines, []);
  });

  test('a base with no content folder makes every file new', () => {
    const repo = tempFolder();
    git(repo, 'init', '-q');
    writeFileSync(join(repo, 'README.md'), 'x\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'base');
    const tree = validTree();
    // The base has no batch file, so a new file cannot cite one (change rule 6).
    for (const file of [FILES.kannu, FILES.kin]) verification(rec(tree, file)).evidence = [];
    // A new batch file cannot hold answers (batch file rule 5), so the tree has none.
    for (const name of [...tree.keys()]) if (name.startsWith('review/')) tree.delete(name);
    writeContent(repo, tree);
    const root = join(repo, 'content');
    assert.deepEqual(validateContent({ root, gitDir: repo, base: 'HEAD', schemaDir }).errors, []);
    // The default git folder is the content folder itself.
    assert.deepEqual(validateContent({ root, base: 'HEAD', schemaDir }).errors, []);
  });

  test('the content folder can be the git working folder', () => {
    const repo = repoWith(validTree());
    const head = validTree();
    rec(head, FILES.kannu).note = 'changed';
    writeContent(repo, head);
    const { errors } = validateContent({ root: join(repo, 'content'), base: 'HEAD', schemaDir });
    assertOneError(lines(errors), /te-kannu: revision:/);
  });

  test('a base file that is not JSON gives a warning, not a failure', () => {
    const base = validTree();
    base.set(FILES.kannu, '{');
    const repo = repoWith(base);
    writeContent(repo, validTree());
    const result = validateContent({ root: join(repo, 'content'), base: 'HEAD', schemaDir });
    assert.deepEqual(result.errors, []);
    assert.ok(lines(result.warnings).some((l) => /te-kannu.*not a JSON object.*skipped/.test(l)));
  });
});

describe('evidence and reopened are append-only (change rule 3)', () => {
  const reopened = { aspect: 'register', revision: 1 };
  const withReopened = (base: Tree) => {
    verification(rec(base, FILES.kannu)).reopened = [reopened];
  };
  const edit = (change: (v: Record<string, unknown>) => void) => (head: Tree) => {
    change(verification(rec(head, FILES.kannu)));
  };

  test('a removed evidence item is an error', () => {
    const result = compare(edit((v) => (v.evidence = [])));
    assertOneError(
      result.errorLines,
      /te-kannu: verification\.evidence: .*batch 2026-12-05-seed-batch, item B1\) was removed or changed/,
    );
  });

  test('an edited evidence item is an error', () => {
    const result = compare(
      edit((v) => {
        (v.evidence as Json[])[0] = { ...(v.evidence as Json[])[0], covers: ['script'] };
      }),
    );
    assertOneError(result.errorLines, /verification\.evidence: .*removed or changed/);
  });

  test('a removed or edited reopened item is an error', () => {
    for (const next of [[], [{ aspect: 'meaning', revision: 1 }]]) {
      const result = compare(
        edit((v) => (v.reopened = next)),
        withReopened,
      );
      assertOneError(result.errorLines, /verification\.reopened: .*aspect register, revision 1/);
    }
  });

  test('kept items, in any key order, and added items pass', () => {
    const result = compare(
      edit((v) => {
        v.evidence = (v.evidence as Json[]).map((e) =>
          Object.fromEntries(Object.entries(e).reverse()),
        );
        v.reopened = [reopened, { aspect: 'meaning', revision: 1 }];
      }),
      withReopened,
    );
    assert.deepEqual(result.errorLines, []);
  });
});

const entry = (id: string, version = 1) => ({ id, first_pack: { packId: 'te-core', version } });
const ships =
  (...entries: ReturnType<typeof entry>[]) =>
  (tree: Tree) => {
    tree.set('shipped-ids.json', JSON.stringify(entries));
  };

describe('a shipped item cannot drop to draft (change rule 7)', () => {
  const drop = (head: Tree) => {
    Object.assign(verification(rec(head, FILES.kannu)), { state: 'draft', reviewer: null });
  };

  test('a shipped ID that drops to draft is an error', () => {
    const result = compare(drop, ships(entry('te-kannu')));
    assertOneError(result.errorLines, /te-kannu: verification\.state: .*cannot drop to draft/);
  });

  test('an ID that did not ship can drop to draft', () => {
    assert.deepEqual(compare(drop).errorLines, []);
  });

  test('a shipped ID can drop to agent-checked', () => {
    const result = compare(
      (head) => {
        Object.assign(verification(rec(head, FILES.kannu)), {
          state: 'agent-checked',
          reviewer: 'linguist',
          promoted_by: null,
        });
      },
      (base) => {
        makeKannuVerified(base);
        ships(entry('te-kannu'))(base);
      },
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a shipped ID with superseded_by can drop to draft', () => {
    const result = compare(
      (head) => {
        drop(head);
        rec(head, FILES.kannu).superseded_by = 'te-tinu';
        rec(head, FILES.kannu).revision = 2;
      },
      (base) => {
        makeTinuShip(base);
        ships(entry('te-kannu'))(base);
      },
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a shipped form ID counts: its record cannot drop to draft', () => {
    const result = compare(drop, ships(entry('te-kannu-plural')));
    assertOneError(
      result.errorLines,
      /te-kannu-plural: verification\.state: .*cannot drop to draft/,
    );
  });

  test('a shipped form that moves into a new draft record is an error', () => {
    // The new lexeme takes the ID of the form, so the head checks accept the tree.
    const result = compare(
      (head) => {
        const kannu = rec(head, FILES.kannu);
        kannu.forms = forms(kannu).filter((f) => f.id !== 'te-kannu-plural');
        kannu.revision = 2;
        cloneLexeme(head, 'te-bava', 'te-kannu-plural');
      },
      ships(entry('te-kannu-plural')),
    );
    assertOneError(
      result.errorLines,
      /te-kannu-plural\.json: te-kannu-plural: verification\.state: .*cannot be a draft/,
    );
  });

  test('a shipped form that moves into a record that is already a draft is an error', () => {
    const result = compare(
      (head) => {
        const kannu = rec(head, FILES.kannu);
        const moved = forms(kannu).find((f) => f.id === 'te-kannu-plural') as Json;
        kannu.forms = forms(kannu).filter((f) => f !== moved);
        kannu.revision = 2;
        const tinu = rec(head, FILES.tinu);
        // The ID keeps the prefix of its old lexeme, so the head checks report that too.
        forms(tinu).push(moved);
        tinu.revision = 2;
        verification(tinu).reopened = [
          { aspect: 'romanization', targets: ['te-kannu-plural'], revision: 2 },
          { aspect: 'forms', targets: ['te-kannu-plural'], revision: 2 },
        ];
      },
      ships(entry('te-kannu-plural')),
    );
    assert.ok(
      result.errorLines.some((l) =>
        /te-tinu\.json: te-kannu-plural: verification\.state: .*cannot drop to draft/.test(l),
      ),
      result.errorLines.join('\n'),
    );
  });

  test('a shipped form with its own superseded_by can be in a draft record', () => {
    const result = compare(
      (head) => {
        drop(head);
        const kannu = rec(head, FILES.kannu);
        (forms(kannu)[0] as Json).superseded_by = 'te-tinu';
        kannu.revision = 2;
      },
      (base) => {
        makeTinuShip(base);
        ships(entry('te-kannu-plural'))(base);
      },
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a broken base file does not hide a shipped draft', () => {
    const base = validTree();
    base.set(FILES.kannu, '[]');
    ships(entry('te-kannu'))(base);
    const repo = repoWith(base);
    const head = validTree();
    drop(head);
    ships(entry('te-kannu'))(head);
    writeContent(repo, head);
    const result = validateContent({ root: join(repo, 'content'), base: 'HEAD', schemaDir });
    assertOneError(lines(result.errors), /te-kannu: verification\.state: .*cannot be a draft/);
  });

  test('a new draft record that never shipped passes', () => {
    const result = compare(
      (head) => void cloneLexeme(head, 'te-bava', 'te-bava-two'),
      ships(entry('te-kannu')),
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a shipped ID that the base already has as a draft is not a new drop', () => {
    const result = compare(
      () => {},
      (base) => {
        drop(base);
        ships(entry('te-kannu'), entry('te-kannu-plural'))(base);
      },
    );
    assert.deepEqual(result.errorLines, []);
  });
});

describe('shipped-ids.json is append-only (section 2, rule 9)', () => {
  const base = ships(entry('te-kannu'), entry('te-tinu'));

  test('a removed entry is an error', () => {
    const result = compare(ships(entry('te-kannu')), base);
    assertOneError(result.errorLines, /shipped-ids\.json: te-tinu: id: .*removed/);
  });

  test('a removed file removes every entry', () => {
    const result = compare((head) => void head.delete('shipped-ids.json'), base);
    assert.equal(result.errorLines.length, 2, result.errorLines.join('\n'));
  });

  test('a changed first_pack is an error', () => {
    const result = compare(ships(entry('te-kannu'), entry('te-tinu', 2)), base);
    assertOneError(
      result.errorLines,
      /te-tinu: first_pack: changed from te-core version 1 to te-core version 2/,
    );
  });

  test('added entries and a new order pass', () => {
    const next = ships(entry('te-bava', 2), entry('te-tinu'), entry('te-kannu'));
    assert.deepEqual(compare(next, base).errorLines, []);
  });

  test('a missing base file counts as empty', () => {
    assert.deepEqual(compare(ships(entry('te-kannu'))).errorLines, []);
  });

  test('a head file that cannot be read gives one error, not one for each entry', () => {
    const result = compare((head) => void head.set('shipped-ids.json', '{}'), base);
    assertOneError(result.errorLines, /shipped-ids\.json.*must be an array/);
  });

  test('a base file that is not valid throws', () => {
    assert.throws(
      () =>
        compare(
          () => {},
          (tree) => void tree.set('shipped-ids.json', '{}'),
        ),
      /Cannot read shipped-ids\.json at the base "HEAD": must be an array/,
    );
  });
});

describe('schema version changes (change rule 1)', () => {
  /** The base has `schema_version` 0 and the old field name `gloss`. The head has version 1. */
  const oldSchema = (base: Tree) => {
    for (const value of base.values()) {
      if (typeof value === 'object' && 'type' in value) value.schema_version = 0;
    }
    const kannu = rec(base, FILES.kannu);
    kannu.gloss = kannu.gloss_en;
    delete kannu.gloss_en;
  };
  const upgrade = (head: Tree) => {
    const now = validTree();
    for (const [path, value] of now) head.set(path, value);
  };

  test('the base is migrated with the forward script before the compare', () => {
    const dir = tempFolder();
    writeFileSync(
      join(dir, '0000-to-0001.ts'),
      `export function migrate(record: Record<string, unknown>) {
  const { gloss, ...rest } = record;
  return { ...rest, ...(gloss ? { gloss_en: gloss } : {}), schema_version: 1 };
}
`,
    );
    assert.deepEqual(compare(upgrade, oldSchema, dir).errorLines, []);
  });

  test('a missing script is one error that names it', () => {
    const dir = join(tempFolder(), 'migrations');
    mkdirSync(dir);
    const result = compare(upgrade, oldSchema, dir);
    assertOneError(result.errorLines, /schema_version: .*0000-to-0001\.ts does not exist/);
    // The message names the script, but not where the folder is on this machine.
    assert.ok(result.errorLines[0]?.includes('migrations/0000-to-0001.ts'), result.errorLines[0]);
    assert.ok(!result.errorLines[0]?.includes(dir), result.errorLines[0]);
  });

  test('a script that returns the wrong version is one error that names it', () => {
    const dir = tempFolder();
    writeFileSync(
      join(dir, '0000-to-0001.ts'),
      `export function migrate(record: Record<string, unknown>) {
  return record;
}
`,
    );
    const result = compare(upgrade, oldSchema, dir);
    assertOneError(
      result.errorLines,
      /schema_version: .*0000-to-0001\.ts returned schema_version 0, not 1/,
    );
  });

  test('a lower head version is an error', () => {
    const result = compare(
      (head) => {
        rec(head, FILES.kannu).schema_version = 1;
      },
      (base) => {
        rec(base, FILES.kannu).schema_version = 2;
      },
    );
    assertOneError(result.errorLines, /base has schema_version 2 and the head has 1; no forward/);
  });
});

describe('--base on the command line', () => {
  const cli = join(repoRoot, 'packages/content-tools/src/cli.ts');
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

  test('without --base, the run prints a notice that names the option', () => {
    const result = run('--root', writeTree(validTree()));
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Notice: .*skipped.*--base <git ref>/);
  });

  test('with --base, the base rules run: exit 0, then exit 1 for a broken rule', () => {
    const repo = repoWith(validTree());
    const root = join(repo, 'content');
    const ok = run('--root', root, '--base', 'HEAD');
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /Base rules compared with commit [0-9a-f]{40}/);
    assert.doesNotMatch(ok.stdout, /Notice:/);
    const head = validTree();
    rec(head, FILES.kannu).note = 'changed';
    writeContent(repo, head);
    const bad = run('--root', root, '--base', 'HEAD');
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /te-kannu: revision:/);
  });

  test('a missing value or a value that starts with - exits 2', () => {
    for (const args of [['--base'], ['--base', ''], ['--base', '--output=x']]) {
      const result = run(...args);
      assert.equal(result.status, 2, args.join(' '));
      assert.match(result.stderr, /--base needs a value/);
    }
  });

  test('a ref that git cannot read exits 2', () => {
    const root = join(repoWith(validTree()), 'content');
    const result = run('--root', root, '--base', 'no-such-ref');
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Cannot read the base "no-such-ref"/);
  });

  test('a content folder outside a git repository exits 2', () => {
    const result = spawnSync(
      process.execPath,
      [cli, '--root', writeTree(validTree()), '--base', 'HEAD'],
      {
        encoding: 'utf8',
        env: { ...process.env, GIT_CEILING_DIRECTORIES: join(tempFolder(), '..') },
      },
    );
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Cannot read the base "HEAD"/);
  });
});
