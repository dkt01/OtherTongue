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

const evidence = (revision: number): Json => ({
  batch: '2026-12-09-batch3',
  item: 'B3-01',
  reviewer: 'ns-1',
  covers: ['meaning'],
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

function run(repo: string) {
  const result = validateContent({
    root: join(repo, 'content'),
    gitDir: repo,
    base: 'HEAD',
    schemaDir,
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
      'row B3-01 of batch 2026-12-09-batch3 was answered before the record was reopened for meaning (revision 2); check that the old answer is about the current text (H13)',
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
    assert.match(result.text, /^Notice: this is a shallow checkout/m);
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
    const lines = promotion(validate(history(verified, demote, reverify), promote));
    const at = lines.findIndex((line) => line.startsWith('added since'));
    assert.match(lines[at] ?? '', /last native-verified \(commit [0-9a-f]{12}\):$/);
    assert.deepEqual(lines.slice(at + 1), [
      '  evidence: batch 2026-12-09-batch3 row B3-01: covers meaning; targets (none)',
      '  reopened: meaning, revision 2',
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
