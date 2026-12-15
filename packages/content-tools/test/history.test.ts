/** The report items that read git history (ADR-0008 section 10, question H13 and list 5). */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { validateContent } from '../src/validate.ts';
import { formatReport } from '../src/verification-report.ts';
import { commitContent, git, repoWith, writeContent } from './base-helpers.ts';
import { FILES, makeKannuVerified, rec, schemaDir, tempFolder, validTree } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const BATCH = 'review/2026-12-09-batch3.md';

const batch = (tree: Tree, answer: string) =>
  void tree.set(
    BATCH,
    [
      '**Batch:** 3',
      '**Reviewer:** ns-1',
      '',
      '| # | Question | Your answer |',
      '|---|---|---|',
      `| B3-01 | What is this word? | ${answer} |`,
      '',
    ].join('\n'),
  );

const verification = (record: Json) =>
  record.verification as { evidence: Json[]; reopened: Json[] } & Json;

const evidence = (revision: number, covers = ['meaning'], targets?: string[]): Json => ({
  batch: '2026-12-09-batch3',
  item: 'B3-01',
  reviewer: 'ns-1',
  covers,
  ...(targets && { targets }),
  revision,
});

/** A new gloss for te-bava, at revision 2, with the `reopened` item that it needs. */
const correct = (tree: Tree) => {
  const bava = rec(tree, FILES.bava);
  Object.assign(bava, { gloss_en: ['cousin'], revision: 2 });
  verification(bava).reopened.push({ aspect: 'meaning', revision: 2 });
};

const cite = (tree: Tree) => void verification(rec(tree, FILES.bava)).evidence.push(evidence(2));

type Step = (tree: Tree) => void;

/** A repository with one first-parent commit for each step. Each step edits the tree. */
function history(...steps: Step[]): { repo: string; tree: Tree } {
  const tree = validTree();
  const [first = () => {}, ...rest] = steps;
  first(tree);
  const repo = repoWith(tree);
  for (const step of rest) {
    step(tree);
    commitContent(repo, tree);
  }
  return { repo, tree };
}

/** Apply `edit` to the working tree and validate it against `HEAD`. */
function validate({ repo, tree }: { repo: string; tree: Tree }, edit: Step) {
  const head = structuredClone(tree);
  edit(head);
  writeContent(repo, head);
  return run(repo);
}

function run(repo: string, migrationsDir?: string) {
  const result = validateContent({
    root: join(repo, 'content'),
    gitDir: repo,
    base: 'HEAD',
    schemaDir,
    migrationsDir,
  });
  assert.deepEqual(result.errors, []);
  const report = result.verification!;
  return {
    warnings: result.warnings.map((w) => w.problem).filter((p) => p.includes('(H13)')),
    report,
    text: formatReport(report),
  };
}

const unanswered: Step = (tree) => batch(tree, '');
const answered: Step = (tree) => batch(tree, 'a brother-in-law');

describe('the warning of question H13', () => {
  test('a row answered before the reopened item of the base gives a warning', () => {
    const result = validate(history(unanswered, answered, correct), cite);
    assert.deepEqual(result.warnings, [
      'the reviewer answered row B3-01 of batch 2026-12-09-batch3 before a change reopened meaning, revision 2. Check that the old answer fits the current text (H13)',
    ]);
    assert.match(result.text, /1\. Anomalies.*\n(.*\n)*? {2}- warning: .*te-bava.*\(H13\)/);
  });

  test('a correction in the same change gives no warning', () => {
    const result = validate(history(unanswered, answered), (head) => {
      correct(head);
      cite(head);
    });
    assert.deepEqual(result.warnings, []);
  });

  test('a row answered after the reopened item gives no warning', () => {
    const result = validate(history(unanswered, correct, answered), cite);
    assert.deepEqual(result.warnings, []);
  });

  describe('a reopened item of one target', () => {
    const reopenPlural: Step = (tree) => {
      const kannu = rec(tree, FILES.kannu);
      kannu.revision = 2;
      verification(kannu).reopened.push({
        aspect: 'romanization',
        targets: ['te-kannu-plural'],
        revision: 2,
      });
    };
    const warnings = (covers: string, target?: string) =>
      validate(history(unanswered, answered, reopenPlural), (head) => {
        const item = evidence(2, [covers], target ? [target] : undefined);
        verification(rec(head, FILES.kannu)).evidence.push(item);
      }).warnings;

    test('evidence for that aspect and target gives a warning', () => {
      const found = warnings('romanization', 'te-kannu-plural');
      assert.equal(found.length, 1);
      assert.match(found[0] ?? '', /reopened romanization for te-kannu-plural, revision 2\./);
    });

    test('evidence for another target gives no warning', () => {
      assert.deepEqual(warnings('romanization', 'te-kannu'), []);
    });
  });

  test('evidence for another aspect gives no warning', () => {
    // The base item has no targets, so only the aspect can reject it.
    const result = validate(history(unanswered, answered, correct), (head) => {
      verification(rec(head, FILES.bava)).evidence.push(evidence(2, ['register']));
    });
    assert.deepEqual(result.warnings, []);
  });

  test('a row answered on a side branch and merged before the reopened item gives a warning', () => {
    const { repo, tree } = history(unanswered);
    git(repo, 'checkout', '-q', '-b', 'side');
    answered(tree);
    commitContent(repo, tree);
    git(repo, 'checkout', '-q', '-');
    git(repo, 'merge', '-q', '--no-ff', '-m', 'merge', 'side');
    correct(tree);
    commitContent(repo, tree);
    assert.equal(validate({ repo, tree }, cite).warnings.length, 1);
  });

  test('a merge counts where it joins the first-parent history', () => {
    const { repo, tree } = history(unanswered);
    git(repo, 'checkout', '-q', '-b', 'side');
    answered(tree);
    commitContent(repo, tree);
    git(repo, 'checkout', '-q', '-');
    const main = validTree();
    unanswered(main);
    correct(main);
    commitContent(repo, main);
    git(repo, 'merge', '-q', '--no-ff', '-m', 'merge', 'side');
    answered(main);
    assert.deepEqual(validate({ repo, tree: main }, cite).warnings, []);
  });

  test('a shallow clone skips the history checks and says so', () => {
    const { repo, tree } = history(unanswered, answered, correct);
    const clone = join(tempFolder(), 'clone');
    const url = pathToFileURL(repo).href;
    git(repo, '-c', 'core.autocrlf=false', 'clone', '-q', '--depth', '1', url, clone);
    const head = structuredClone(tree);
    cite(head);
    writeFileSync(join(clone, 'content', FILES.bava), JSON.stringify(head.get(FILES.bava)));
    const result = run(clone);
    assert.deepEqual(result.warnings, []);
    assert.match(result.text, /^Notice: this shallow checkout has no complete history/m);
  });
});

describe('list 5 of a re-promotion', () => {
  const promote: Step = (tree) =>
    void Object.assign(verification(rec(tree, FILES.kannu)), {
      state: 'native-verified',
      reviewer: 'ns-1',
      promoted_by: 'maintainer-1',
    });
  const verified: Step = (tree) => {
    answered(tree);
    makeKannuVerified(tree);
  };
  const demote: Step = (tree) => {
    const kannu = rec(tree, FILES.kannu);
    Object.assign(kannu, { gloss_en: ['eyes'], revision: 2 });
    Object.assign(verification(kannu), {
      state: 'agent-checked',
      reviewer: 'linguist',
      promoted_by: null,
    });
    verification(kannu).reopened.push({ aspect: 'meaning', revision: 2 });
  };
  const reverify: Step = (tree) =>
    void verification(rec(tree, FILES.kannu)).evidence.push(evidence(2));

  const promotion = (result: ReturnType<typeof run>) => result.report.promotions[0] ?? [];

  test('it lists the items added since the record was last native-verified', () => {
    const past = history(verified, demote, reverify);
    const commit = String(git(past.repo, 'rev-parse', 'HEAD~2')).slice(0, 12);
    const lines = promotion(validate(past, promote));
    const at = lines.findIndex((line) => line.startsWith('added since'));
    assert.equal(lines[at], `added since it was last native-verified (commit ${commit}):`);
    assert.deepEqual(lines.slice(at + 1), [
      '  evidence: batch 2026-12-09-batch3 row B3-01: covers meaning; targets (none)',
      '  reopened: meaning, revision 2',
    ]);
  });

  test('a migration script that fails on an old version does not fail the run', () => {
    const migrationsDir = tempFolder();
    writeFileSync(
      join(migrationsDir, '0000-to-0001.ts'),
      `export function migrate() {
  throw new Error('this script cannot read the old record');
}
`,
    );
    const old: Step = (tree) => {
      verified(tree);
      rec(tree, FILES.kannu).schema_version = 0;
    };
    const current: Step = (tree) => {
      rec(tree, FILES.kannu).schema_version = 1;
      demote(tree);
    };
    const { repo, tree } = history(old, current, reverify);
    const head = structuredClone(tree);
    promote(head);
    writeContent(repo, head);
    // The lines of the promotion stay, and there are no "added since" lines.
    assert.deepEqual(promotion(run(repo, migrationsDir)), [
      'te-kannu (te/lexemes/te-kannu.json): reviewer ns-1, promoted_by maintainer-1',
      'forms for te-kannu-oblique: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)',
      'forms for te-kannu-plural: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)',
      'meaning: batch 2026-12-09-batch3 row B3-01 (ns-1, revision 2)',
      'register: batch 2026-12-05-seed-batch row A1 (ns-1, revision 1)',
      'romanization for te-kannu: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)',
      'romanization for te-kannu-oblique: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)',
      'romanization for te-kannu-plural: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)',
      'script: batch 2026-12-05-seed-batch row A1 (ns-1, revision 1)',
    ]);
  });

  test('a first promotion has no such lines', () => {
    const checked: Step = (tree) => {
      verified(tree);
      Object.assign(verification(rec(tree, FILES.kannu)), {
        state: 'agent-checked',
        reviewer: 'linguist',
        promoted_by: null,
      });
    };
    const lines = promotion(validate(history(checked), promote));
    assert.ok(lines.length > 1);
    assert.ok(!lines.some((line) => line.startsWith('added since')));
  });
});
