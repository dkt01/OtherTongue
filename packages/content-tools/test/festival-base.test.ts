/**
 * The festival record against a base commit: the change rules for its 2 aspects (ADR-0008
 * Amendment 5; festival spec section 3, rule 8) and the festival report (spec section 2, rule 6).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { formatFestivalReport } from '../src/festival-report.ts';
import { assertOneError, compare, repoWith, writeContent } from './base-helpers.ts';
import {
  expected,
  FEST,
  festivalTree,
  fixed,
  note,
  official,
  setState,
  TODAY,
} from './festival-helpers.ts';
import { rec, repoRoot } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const harvest = (tree: Tree) => rec(tree, FEST.harvest);
const verification = (record: Json) =>
  record.verification as { evidence: Json[]; reopened: Json[] } & Json;

/** Validate `edit` against a base that is the festival tree after `setup`. */
const change = (edit: (head: Tree) => void, setup: (base: Tree) => void = () => {}) =>
  compare(edit, setup, undefined, festivalTree, TODAY);

/** The base has the `decorate` festival as `agent-checked`, so that a change can reopen it. */
const agentChecked = (base: Tree) => setState(harvest(base), 'agent-checked');

const reportOf = (result: ReturnType<typeof change>): string => {
  assert.ok(result.festivalReport, 'the run has no festival report');
  return formatFestivalReport(result.festivalReport);
};

describe('festival record: change rules', () => {
  test('a change of a field of the aspect festival needs a reopened item for it', () => {
    const fields: Json = {
      name_en: 'Kite day',
      summary_en: 'A day of kites',
      when_en: 'The middle of January',
      greetings: [],
      notice_en: 'It is the kite day. That is why the app has kites.',
      look_en: 'Kites on each card.',
    };
    for (const [field, value] of Object.entries(fields)) {
      const without = change((head) => {
        Object.assign(harvest(head), { [field]: value, revision: 2 });
      }, agentChecked);
      assertOneError(
        without.errorLines,
        /verification\.reopened: a field of festival changed; add a reopened item for festival with revision 2/,
      );
    }
    const withItem = change((head) => {
      Object.assign(harvest(head), { ...fields, revision: 2 });
      verification(harvest(head)).reopened.push({ aspect: 'festival', revision: 2 });
    }, agentChecked);
    assert.deepEqual(withItem.errorLines, []);
  });

  test('a change of skin needs a reopened item for the aspect drawing', () => {
    const without = change((head) => {
      Object.assign(harvest(head), { skin: 'kites', revision: 2 });
    }, agentChecked);
    assertOneError(
      without.errorLines,
      /verification\.reopened: a field of drawing changed; add a reopened item for drawing with revision 2/,
    );
    const withItem = change((head) => {
      Object.assign(harvest(head), { skin: 'kites', revision: 2 });
      verification(harvest(head)).reopened.push({ aspect: 'drawing', revision: 2 });
    }, agentChecked);
    assert.deepEqual(withItem.errorLines, []);
  });

  test('a native-verified festival that is reopened loses its state', () => {
    const { errorLines } = change((head) => {
      Object.assign(harvest(head), { name_en: 'Kite day', revision: 2 });
      verification(harvest(head)).reopened.push({ aspect: 'festival', revision: 2 });
    });
    assert.ok(
      errorLines.some((line) => /lower the state to agent-checked or draft/.test(line)),
      errorLines.join('\n'),
    );
  });

  test('dates, yearly, list_order and sources are outside all aspects', () => {
    // The festival stays native-verified: these fields need a new revision and no new answer.
    const { errorLines } = change((head) => {
      Object.assign(harvest(head), {
        dates: [official('2027-01-14', '2027-01-15'), official('2028-01-15')],
        yearly: true,
        list_order: 5,
        sources: [{ source: 'te-src-web' }],
        revision: 2,
      });
    });
    assert.deepEqual(errorLines, []);
  });

  test('culture_note is outside all aspects (Amendment 5, point 3)', () => {
    // The festival names another note and stays native-verified, with a new revision.
    const { errorLines } = change(
      (head) => {
        Object.assign(harvest(head), { culture_note: 'te-note-other', revision: 2 });
      },
      (base) => {
        base.set('te/notes/te-note-other.json', note('te-note-other', 'It is a day in January.'));
      },
    );
    assert.deepEqual(errorLines, []);
  });

  test('a change of a date row is a content change: it needs the next revision', () => {
    const { errorLines } = change((head) => {
      harvest(head).dates = [official('2027-01-15')];
    });
    assertOneError(errorLines, /revision: the content changed, so revision must be 2/);
  });

  test('a festival that becomes note-only has no drawing to reopen', () => {
    const { errorLines } = change((head) => {
      const festival = harvest(head);
      for (const field of ['skin', 'list_order', 'notice_en', 'look_en']) delete festival[field];
      Object.assign(festival, { kind: 'note-only', revision: 2 });
      verification(festival).reopened.push({ aspect: 'festival', revision: 2 });
    }, agentChecked);
    assert.deepEqual(errorLines, []);
  });

  test('a festival that becomes decorate gets a reopened item for drawing', () => {
    const { errorLines } = change((head) => {
      const festival = rec(head, FEST.quiet);
      Object.assign(festival, {
        kind: 'decorate',
        skin: 'quiet',
        list_order: 2,
        notice_en: 'It is a quiet day. That is why the app has a lamp.',
        look_en: 'A lamp on the Learn page.',
        revision: 2,
      });
      setState(festival, 'agent-checked');
      verification(festival).reopened.push({ aspect: 'festival', revision: 2 });
    });
    assertOneError(
      errorLines,
      /te-fest-quiet: verification\.reopened: a field of drawing changed; add a reopened item for drawing with revision 2/,
    );
  });

  test('a new festival file cannot be native-verified', () => {
    const added = change(
      (head) => head.set(FEST.harvest, festivalTree().get(FEST.harvest) as Json),
      (base) => base.delete(FEST.harvest),
    );
    assertOneError(
      added.errorLines,
      /te-fest-harvest: verification\.state: a new file cannot be native-verified/,
    );
  });
});

describe('festival record: new evidence (batch file rule 6)', () => {
  const BATCH = 'review/2026-12-20-batch9.md';
  const batch = (tree: Tree) =>
    void tree.set(
      BATCH,
      [
        '**Batch:** 9',
        '**Reviewer:** ns-1',
        '',
        '| # | Question | Your answer |',
        '|---|---|---|',
        '| B9-01 | Is the name అమ్మ right for this day? | yes |',
        '| B9-02 | Is the drawing of kites right? | yes |',
        '',
      ].join('\n'),
    );
  const cite = (item: string, covers: string[]) => (head: Tree) =>
    void verification(harvest(head)).evidence.push({
      batch: '2026-12-20-batch9',
      item,
      reviewer: 'ns-1',
      covers,
      revision: 1,
    });
  const setup = (base: Tree) => {
    batch(base);
    agentChecked(base);
  };

  test('a row that has the script of the name lexeme gives no warning', () => {
    const { errorLines, warnings } = change(cite('B9-01', ['festival']), setup);
    assert.deepEqual(errorLines, []);
    assert.deepEqual(warnings, []);
  });

  test('a row without it gives the warning of batch file rule 6', () => {
    const { errorLines, warnings } = change(cite('B9-02', ['drawing']), setup);
    assert.deepEqual(errorLines, []);
    assert.equal(warnings.length, 1);
    assert.match(
      warnings[0]?.problem ?? '',
      /row B9-02 of batch 2026-12-20-batch9 names no script or kin path of te-fest-harvest/,
    );
  });
});

describe('festival report', () => {
  test('a new festival record prints both lists', () => {
    const result = change(
      (head) => {
        const festival = festivalTree().get(FEST.harvest) as Json;
        setState(festival, 'agent-checked');
        head.set(FEST.harvest, festival);
      },
      (base) => base.delete(FEST.harvest),
    );
    assert.deepEqual(result.errorLines, []);
    assert.equal(
      reportOf(result),
      [
        'Festival report',
        '1. Festivals (kind, state in the pack, decoration)',
        '  - te-fest-harvest: decorate, agent-checked, decoration no',
        '      decoration blocked by: te-fest-harvest (agent-checked)',
        '  - te-fest-quiet: note-only, native-verified, decoration no',
        '2. Date rows changed',
        '  - te-fest-harvest: 2027-01-14 to 2027-01-15 (official), new or changed',
        '      source: A word list (te-src-web)',
      ].join('\n'),
    );
  });

  test('a festival with each record native-verified gets the decoration', () => {
    const text = reportOf(
      change((head) => {
        Object.assign(harvest(head), { dates: [], revision: 2 });
      }),
    );
    assert.match(text, /^ {2}- te-fest-harvest: decorate, native-verified, decoration yes$/m);
    assert.doesNotMatch(text, /blocked by/);
  });

  test('it names each record that blocks a decoration, with the state of the record', () => {
    const text = reportOf(
      change((head) => {
        setState(harvest(head), 'agent-checked');
        setState(rec(head, FEST.harvestNote), 'agent-checked');
        setState(rec(head, FEST.name), 'agent-checked');
        setState(rec(head, FEST.greeting), 'draft');
      }),
    );
    assert.match(
      text,
      /^ {6}decoration blocked by: te-fest-harvest \(agent-checked\), te-note-fest-harvest \(agent-checked\), te-amma \(agent-checked\), te-ex-greeting \(draft\)$/m,
    );
    assert.match(text, /^ {2}- te-fest-harvest: decorate, agent-checked, decoration no$/m);
  });

  test('a word of the note does not block the decoration', () => {
    const text = reportOf(
      change((head) => {
        setState(rec(head, FEST.word), 'agent-checked');
        // The report prints when a festival record changes.
        Object.assign(harvest(head), { yearly: true, revision: 2 });
      }),
    );
    assert.match(text, /te-fest-harvest: decorate, native-verified, decoration yes/);
  });

  test('a festival with a draft note is not in the pack, and the report says why', () => {
    const text = reportOf(change((head) => setState(rec(head, FEST.harvestNote), 'draft')));
    assert.match(text, /^ {2}- te-fest-harvest: decorate, not in the pack, decoration no$/m);
    assert.match(text, /^ {6}not in the pack because of: te-note-fest-harvest \(draft\)$/m);
    assert.match(text, /^ {6}decoration blocked by: te-note-fest-harvest \(draft\)$/m);
  });

  test('it prints no reader role and no count of readers', () => {
    const result = change((head) => {
      setState(harvest(head), 'agent-checked');
      Object.assign(harvest(head), { dates: [expected('2027-03-09', '2027-03-11')], revision: 2 });
    });
    const text = reportOf(result);
    for (const role of ['ns-1', 'linguist', 'maintainer-1']) {
      assert.ok(!text.includes(role), `the report has the role ${role}:\n${text}`);
    }
    assert.doesNotMatch(text, /reviewer|reader|native speaker|evidence/i);
    // No number stands for readers: the digits of the report are in IDs, dates and list titles.
    const digits = text
      .replace(/^[12]\. /gm, '')
      .replace(/\d{4}-\d{2}-\d{2}/g, '')
      .replace(/te-[a-z0-9-]+/g, '');
    assert.doesNotMatch(digits, /\d/);
  });

  test('a change that touches no festival prints no report', () => {
    const result = change((head) => {
      head.set('te/notes/te-note-other.json', {
        ...note('te-note-other', 'It is a note.'),
        verification: {
          state: 'draft',
          reviewer: null,
          promoted_by: null,
          evidence: [],
          reopened: [],
        },
      });
    });
    assert.deepEqual(result.errorLines, []);
    assert.equal(result.festivalReport, undefined);
    assert.equal(change(() => {}).festivalReport, undefined);
  });

  test('a change of a record that a festival names prints the report', () => {
    const named: [string, RegExp][] = [
      [FEST.name, /decoration blocked by: te-amma \(agent-checked\)/],
      [FEST.harvestNote, /decoration blocked by: te-note-fest-harvest \(agent-checked\)/],
      [FEST.greeting, /decoration blocked by: te-ex-greeting \(agent-checked\)/],
    ];
    for (const [file, pattern] of named) {
      const result = change((head) => setState(rec(head, file), 'agent-checked'));
      assert.match(reportOf(result), pattern);
      assert.match(reportOf(result), /^2\. Date rows changed\n {2}\(none\)$/m);
    }
  });

  test('list 2 has each new, changed and removed row, with the title of each source', () => {
    const text = reportOf(
      change(
        (head) => {
          Object.assign(harvest(head), {
            dates: [
              fixed('2026-12-25'),
              { ...official('2027-01-15'), sources: [{ source: 'te-src-web', locator: 'row 3' }] },
              {
                ...official('2028-01-15'),
                sources: [{ source: 'te-src-web' }, { source: 'te-src-b' }],
              },
            ],
            revision: 2,
          });
        },
        (base) => {
          base.set('te/sources/te-src-b.json', {
            ...rec(base, FEST.order),
            id: 'te-src-b',
            title: 'A second list',
          });
          harvest(base).dates = [fixed('2026-12-25'), official('2027-01-14', '2027-01-15')];
        },
      ),
    );
    assert.equal(
      text.slice(text.indexOf('2. Date rows changed')),
      [
        '2. Date rows changed',
        '  - te-fest-harvest: 2027-01-14 to 2027-01-15 (official), removed',
        '  - te-fest-harvest: 2027-01-15 (official), new or changed',
        '      source: A word list (te-src-web), row 3',
        '  - te-fest-harvest: 2028-01-15 (official), new or changed',
        '      source: A word list (te-src-web)',
        '      source: A second list (te-src-b)',
      ].join('\n'),
    );
  });

  test('a row that only gets another citation prints one time, as new or changed', () => {
    const text = reportOf(
      change((head) => {
        Object.assign(harvest(head), {
          dates: [
            {
              ...official('2027-01-14', '2027-01-15'),
              sources: [{ source: 'te-src-web', locator: 'row 3' }],
            },
          ],
          revision: 2,
        });
      }),
    );
    assert.equal(
      text.slice(text.indexOf('2. Date rows changed')),
      [
        '2. Date rows changed',
        '  - te-fest-harvest: 2027-01-14 to 2027-01-15 (official), new or changed',
        '      source: A word list (te-src-web), row 3',
      ].join('\n'),
    );
  });

  test('a fixed row with no source says so', () => {
    const text = reportOf(
      change((head) => {
        Object.assign(harvest(head), { dates: [fixed('2027-12-25')], revision: 2 });
      }),
    );
    assert.match(
      text,
      /^ {2}- te-fest-harvest: 2027-12-25 \(fixed\), new or changed\n {6}source: \(none\)$/m,
    );
  });

  test('a removed festival record is in list 2', () => {
    const text = reportOf(change((head) => head.delete(FEST.harvest)));
    assert.doesNotMatch(text, /te-fest-harvest: decorate/);
    assert.match(
      text,
      /^ {2}- te-fest-harvest: the festival record was removed \(te\/festivals\/te-fest-harvest\.json\)$/m,
    );
  });

  test('a control character of a text cannot add a line', () => {
    const text = reportOf(
      change(
        (head) => {
          Object.assign(harvest(head), { dates: [official('2027-01-16')], revision: 2 });
        },
        (base) => (rec(base, FEST.order).title = 'A list\n  - te-fest-fake: decorate'),
      ),
    );
    assert.match(text, /source: A list\\u\{a\} {2}- te-fest-fake: decorate \(te-src-web\)/);
  });

  test('the command prints the report after the verification report, only with a base', () => {
    const tree = festivalTree();
    const repo = repoWith(tree);
    const head = structuredClone(tree);
    Object.assign(harvest(head), { dates: [official('2027-01-16')], revision: 2 });
    writeContent(repo, head);
    const cli = join(repoRoot, 'packages/content-tools/src/cli.ts');
    const run = (...args: string[]) =>
      execFileSync(process.execPath, [cli, '--root', join(repo, 'content'), ...args], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    assert.doesNotMatch(run(), /^Festival report$/m);
    const withBase = run('--base', 'HEAD');
    assert.match(
      withBase,
      /^6\. Question IDs removed\n {2}\(none\)\nFestival report\n1\. Festivals \(kind, state in the pack, decoration\)$/m,
    );
    assert.match(withBase, /^ {2}- te-fest-harvest: 2027-01-16 \(official\), new or changed$/m);
    assert.match(withBase, /^By type: .*festival 2/m);
  });
});
