import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  EXIT,
  HELP,
  THRESHOLD,
  assertAllowed,
  bdRunner,
  buildReport,
  findCandidates,
  formatReport,
  main,
  normalizeTarget,
  priorityFor,
} from './tool-debt.mjs';

const temp = mkdtempSync(join(tmpdir(), 'ot-tool-debt-'));
after(() => rmSync(temp, { recursive: true, force: true }));

const ROOT = 'C:/work/OtherTongue';
const NOW = new Date(2026, 11, 10, 12);

const bead = (id, extra = {}) => ({
  id: `OtherTongue-${id}`,
  title: `title of ${id}`,
  description: '',
  status: 'open',
  priority: 3,
  labels: ['tool-debt'],
  ...extra,
});

/** A bd that answers from a list of beads and records every call. It stores nothing. */
function fakeBd(beads = [], { fail } = {}) {
  const calls = [];
  const bd = (args) => {
    assertAllowed(args);
    calls.push(args);
    if (fail?.(args)) throw new Error('bd failed: no');
    if (args[0] === 'list') {
      const label = args.includes('--label') ? args[args.indexOf('--label') + 1] : null;
      return JSON.stringify(beads.filter((b) => !label || b.labels?.includes(label)));
    }
    if (args[0] === 'show') {
      const found = beads.find((b) => b.id === args[1] || b.id === `OtherTongue-${args[1]}`);
      if (!found) throw new Error('bd show failed: not found');
      return JSON.stringify([found]);
    }
    return args[0] === 'create' ? 'OtherTongue-new1\n' : '';
  };
  bd.calls = calls;
  bd.writes = () => calls.filter((c) => !['list', 'show'].includes(c[0]));
  return bd;
}

function run(argv, bd) {
  let output = '';
  let errors = '';
  const code = main(argv, {
    bd,
    now: NOW,
    roots: [ROOT],
    out: (s) => (output += s),
    err: (s) => (errors += s),
  });
  return { code, output, errors };
}

const option = (args, name) => args[args.indexOf(name) + 1];

const work = bead('work', { labels: ['web'], title: 'work bead' });
const fileArgs = (...extra) => [
  'file',
  '--target',
  'scripts\\doctor.mjs',
  '--title',
  'reports a missing tool as present',
  '--what',
  'doctor said OK',
  '--expected',
  'doctor fails',
  '--workaround',
  'checked by hand',
  '--from',
  'work',
  ...extra,
];

describe('target', () => {
  const normalize = (raw) => normalizeTarget(raw, { roots: [ROOT, `${ROOT}-wt/ab1`], cwd: temp });

  test('a path gets forward slashes, no line number and no leading ./', () => {
    assert.equal(normalize('apps\\web\\src\\a.test.ts:323'), 'apps/web/src/a.test.ts');
    assert.equal(normalize('./docs/codex.md'), 'docs/codex.md');
    assert.equal(normalize('.claude/agents/builder-rust.md'), '.claude/agents/builder-rust.md');
  });

  test('an absolute path in a checkout or a worktree is relative to its root', () => {
    assert.equal(normalize(`${ROOT}/docs/codex.md`), 'docs/codex.md');
    assert.equal(normalize(`${ROOT}-wt/ab1/scripts/x.mjs`), 'scripts/x.mjs');
  });

  test('a path relative to a subfolder becomes relative to the root', () => {
    const root = join(temp, 'repo');
    mkdirSync(join(root, 'apps', 'web'), { recursive: true });
    writeFileSync(join(root, 'apps', 'web', 'vite.config.ts'), '');
    const options = { roots: [root], cwd: join(root, 'apps') };
    assert.equal(normalizeTarget('web/vite.config.ts', options), 'apps/web/vite.config.ts');
  });

  test('a file with no extension is a path, in the target and in the search', () => {
    const root = join(temp, 'extensionless');
    mkdirSync(root);
    writeFileSync(join(root, 'Dockerfile'), '');
    assert.equal(normalizeTarget('Dockerfile', { roots: [root], cwd: root }), 'Dockerfile');
    const beads = [bead('a', { description: 'the Dockerfile has an old base image' })];
    assert.equal(findCandidates(beads, 'Dockerfile', root).length, 1);
  });

  test('a tool name is lowercase', () => {
    assert.equal(normalize('  GH  PR Create '), 'gh pr create');
    assert.equal(normalize('/build-bead'), 'build-bead');
    assert.equal(normalize('EnterWorktree'), 'enterworktree');
  });
});

describe('search', () => {
  const beads = [
    bead('b', { title: 'Slow test in packs.test.ts' }),
    bead('c', { description: 'see apps/web/src/lib/packs/packs.test.ts:323' }),
    bead('a', { metadata: { debt_target: 'apps/web/src/lib/packs/packs.test.ts' } }),
    bead('d', { description: 'otherpacks.test.ts is a different file' }),
  ];

  test('target matches come first, then beads that name the file', () => {
    const found = findCandidates(beads, 'apps/web/src/lib/packs/packs.test.ts');
    assert.deepEqual(
      found.map((c) => [c.bead.id.slice(-1), c.match]),
      [
        ['a', 'target'],
        ['b', 'name'],
        ['c', 'name'],
      ],
    );
  });

  test('a generic file name needs its folder, so two SKILL.md targets differ', () => {
    const skills = [
      bead('a', { description: 'see .claude/skills/build-bead/SKILL.md:40' }),
      bead('b', { description: 'see .claude\\skills\\review-panel\\SKILL.md' }),
      bead('c', { title: 'a SKILL.md has no owner' }),
    ];
    const ids = (name) =>
      findCandidates(skills, `.claude/skills/${name}/SKILL.md`).map((c) => c.bead.id.slice(-1));
    assert.deepEqual(ids('build-bead'), ['a']);
    assert.deepEqual(ids('review-panel'), ['b']);
  });

  test('a skill file also matches the skill name', () => {
    const named = [
      bead('a', { title: '/build-bead skips the worktree' }),
      bead('b', { description: 'run `/build-bead` again' }),
      bead('c', { metadata: { debt_target: 'build-bead' } }),
      bead('d', { description: 'see docs/build-bead and /build-beads' }),
    ];
    const found = findCandidates(named, '.claude/skills/build-bead/SKILL.md');
    assert.deepEqual(
      found.map((c) => c.bead.id.slice(-1)),
      ['a', 'b', 'c'],
    );
  });

  test('a generic name at the root does not match the same name in a folder', () => {
    const readmes = [
      bead('a', { description: 'README.md is out of date' }),
      bead('b', { description: 'see apps/web/README.md' }),
    ];
    assert.deepEqual(
      findCandidates(readmes, 'README.md').map((c) => c.bead.id.slice(-1)),
      ['a'],
    );
  });

  test('a tool name matches a whole word in a title only', () => {
    const tools = [
      bead('a', { title: 'bd update replaces notes' }),
      bead('b', { title: 'abd is not the tool' }),
      bead('c', { description: 'run bd show' }),
    ];
    assert.deepEqual(
      findCandidates(tools, 'bd').map((c) => c.bead.id),
      ['OtherTongue-a'],
    );
  });
});

describe('file', () => {
  test('with no match creates one bead with the fixed content', () => {
    const bd = fakeBd([work]);
    const result = run(fileArgs(), bd);
    assert.equal(result.code, EXIT.ok, result.errors);
    assert.match(result.output, /Created OtherTongue-new1 \(P3\)/);
    assert.equal(bd.writes().length, 1);
    const [create] = bd.writes();
    assert.equal(create[0], 'create');
    assert.equal(
      option(create, '--title'),
      'scripts/doctor.mjs: reports a missing tool as present',
    );
    assert.equal(option(create, '--type'), 'bug');
    assert.equal(option(create, '--labels'), 'tool-debt,factory');
    assert.equal(option(create, '--priority'), 'P3');
    assert.equal(option(create, '--deps'), 'discovered-from:OtherTongue-work');
    assert.deepEqual(JSON.parse(option(create, '--metadata')), {
      debt_target: 'scripts/doctor.mjs',
      seen: 1,
    });
    assert.equal(
      option(create, '--acceptance'),
      'The expected behavior holds and the reproduce steps no longer fail.',
    );
    const description = option(create, '--description');
    assert.deepEqual(
      [...description.matchAll(/^## (.+)$/gm)].map((m) => m[1]),
      ['Target', 'What happened', 'Expected', 'Workaround', 'Reproduce', 'Cost', 'Seen'],
    );
    assert.match(description, /Count 1, first on 2026-12-10\./);
  });

  test('--area sets the second label, and a comma is rejected', () => {
    const bd = fakeBd([work]);
    run(fileArgs('--area', 'web'), bd);
    assert.equal(option(bd.writes()[0], '--labels'), 'tool-debt,web');
    assert.equal(run(fileArgs('--area', 'web,human'), fakeBd([work])).code, EXIT.usage);
  });

  test('with a match exits 3, lists the candidates and writes nothing', () => {
    const match = bead('old', { priority: 2, metadata: { debt_target: 'scripts/doctor.mjs' } });
    const bd = fakeBd([work, match]);
    const result = run(fileArgs(), bd);
    assert.equal(result.code, EXIT.candidates);
    assert.match(result.output, /OtherTongue-old {2}P2 {2}open {2}seen 1 {2}by target {2}title/);
    assert.deepEqual(bd.writes(), []);
  });

  test('a closed bead and a bead without the label are not candidates', () => {
    const metadata = { debt_target: 'scripts/doctor.mjs' };
    const bd = fakeBd([
      work,
      bead('shut', { status: 'closed', metadata }),
      bead('plain', { labels: [], metadata }),
    ]);
    const result = run(fileArgs(), bd);
    assert.equal(result.code, EXIT.ok);
    assert.equal(bd.writes()[0][0], 'create');
    assert.match(result.output, /closed, may be a regression/);
    assert.match(result.output, /OtherTongue-shut/);
    assert.doesNotMatch(result.output, /OtherTongue-plain/);
  });

  test('with no closed match says nothing about a regression', () => {
    assert.doesNotMatch(run(fileArgs(), fakeBd([work])).output, /regression/);
  });

  test('--new creates a bead in spite of a match', () => {
    const bd = fakeBd([work, bead('old', { title: 'doctor.mjs is slow' })]);
    assert.equal(run(fileArgs('--new'), bd).code, EXIT.ok);
    assert.equal(bd.writes()[0][0], 'create');
  });

  test('--blocks sets P1 and makes the --from bead depend on the new bead', () => {
    const bd = fakeBd([work]);
    const result = run(fileArgs('--blocks'), bd);
    assert.equal(result.code, EXIT.ok, result.errors);
    const [create, dep] = bd.writes();
    assert.equal(option(create, '--priority'), 'P1');
    assert.deepEqual(dep, ['dep', 'add', 'OtherTongue-work', 'OtherTongue-new1']);
  });

  test('a failed dependency names the new bead and the command to run', () => {
    const bd = fakeBd([work], { fail: (args) => args[0] === 'dep' });
    const result = run(fileArgs('--blocks'), bd);
    assert.equal(result.code, EXIT.failed);
    assert.match(result.errors, /Created OtherTongue-new1, but a later step failed/);
    assert.match(result.errors, /bd dep add OtherTongue-work OtherTongue-new1/);
  });

  test('an unknown --from bead fails before any write', () => {
    const bd = fakeBd([]);
    assert.equal(run(fileArgs(), bd).code, EXIT.failed);
    assert.deepEqual(bd.writes(), []);
  });

  test('wrong arguments exit 2', () => {
    for (const argv of [
      [],
      ['nothing'],
      ['file', '--target', 'x.mjs'],
      fileArgs('--unknown'),
      fileArgs('--new', '--seen-again', 'old'),
      fileArgs('--all'),
      ['report', '--since', 'soon'],
    ]) {
      const bd = fakeBd([work]);
      assert.equal(run(argv, bd).code, EXIT.usage, argv.join(' '));
      assert.deepEqual(bd.writes(), []);
    }
  });
});

describe('--seen-again', () => {
  const old = (extra) =>
    bead('old', { metadata: { debt_target: 'scripts/doctor.mjs', seen: 1 }, ...extra });

  test('appends one note, adds 1 to seen, raises the priority, creates no bead', () => {
    const bd = fakeBd([work, old()]);
    const result = run(fileArgs('--seen-again', 'old'), bd);
    assert.equal(result.code, EXIT.ok, result.errors);
    assert.deepEqual(bd.writes(), [
      [
        'update',
        'OtherTongue-old',
        '--append-notes',
        'seen again 2026-12-10 from OtherTongue-work: doctor said OK. Workaround: checked by hand',
        '--set-metadata',
        'seen=2',
        '--priority',
        'P2',
      ],
      ['dep', 'add', 'OtherTongue-old', 'OtherTongue-work', '--type', 'discovered-from'],
    ]);
  });

  test('the priority is P3, then P2, then P1', () => {
    assert.deepEqual(
      [1, 2, 3, 4].map((seen) => priorityFor(seen, false)),
      [3, 2, 1, 1],
    );
    const bd = fakeBd([work, old({ priority: 2, metadata: { seen: 2 } })]);
    run(fileArgs('--seen-again', 'old'), bd);
    assert.equal(option(bd.writes()[0], '--priority'), 'P1');
    assert.ok(bd.writes()[0].includes('seen=3'));
  });

  test('never lowers a priority', () => {
    const bd = fakeBd([work, old({ priority: 0 })]);
    run(fileArgs('--seen-again', 'old'), bd);
    assert.ok(!bd.writes()[0].includes('--priority'));
  });

  test('adds a target to a bead that has none, and counts it as seen once', () => {
    const bd = fakeBd([work, old({ metadata: undefined })]);
    run(fileArgs('--seen-again', 'OtherTongue-old'), bd);
    const [update] = bd.writes();
    assert.ok(update.includes('seen=2'));
    assert.ok(update.includes('debt_target=scripts/doctor.mjs'));
  });

  test('does not add a discovered-from link that is there', () => {
    const dependencies = [{ depends_on_id: 'OtherTongue-work', type: 'discovered-from' }];
    const bd = fakeBd([work, old({ dependencies })]);
    run(fileArgs('--seen-again', 'old'), bd);
    assert.deepEqual(
      bd.writes().map((c) => c[0]),
      ['update'],
    );
  });

  test('with --blocks sets P1 and adds the blocking dependency once', () => {
    const bd = fakeBd([work, old()]);
    run(fileArgs('--seen-again', 'old', '--blocks'), bd);
    assert.equal(option(bd.writes()[0], '--priority'), 'P1');
    assert.deepEqual(bd.writes().at(-1), ['dep', 'add', 'OtherTongue-work', 'OtherTongue-old']);

    const blocked = {
      ...work,
      dependencies: [{ id: 'OtherTongue-old', dependency_type: 'blocks' }],
    };
    const again = fakeBd([blocked, old()]);
    run(fileArgs('--seen-again', 'old', '--blocks'), again);
    assert.equal(again.writes().filter((c) => c[0] === 'dep').length, 1);
  });

  test('rejects a closed bead and a bead without the label', () => {
    for (const target of [old({ status: 'closed' }), old({ labels: [] })]) {
      const bd = fakeBd([work, target]);
      assert.equal(run(fileArgs('--seen-again', 'old'), bd).code, EXIT.usage);
      assert.deepEqual(bd.writes(), []);
    }
  });
});

describe('--dry-run', () => {
  const beads = [
    bead('lx', { status: 'closed', labels: ['web'], title: 'Fix timeout in packs.test.ts' }),
    bead('op', { title: 'packs.test.ts is slow' }),
  ];
  const argv = ['file', '--target', 'apps/web/src/lib/packs/packs.test.ts', '--dry-run'];

  test('searches open tool-debt beads and only reads', () => {
    const bd = fakeBd(beads);
    const result = run(argv, bd);
    assert.equal(result.code, EXIT.candidates);
    assert.match(result.output, /OtherTongue-op/);
    assert.doesNotMatch(result.output, /OtherTongue-lx/);
    assert.deepEqual(bd.writes(), []);
  });

  test('--all also finds closed beads without the label', () => {
    const bd = fakeBd(beads);
    const result = run([...argv, '--all'], bd);
    assert.match(result.output, /OtherTongue-lx {2}P3 {2}closed/);
    assert.deepEqual(bd.writes(), []);
  });

  test('exits 0 with no candidates', () => {
    assert.equal(run(argv, fakeBd([])).code, EXIT.ok);
  });
});

describe('report', () => {
  const since = new Date('2026-12-01T00:00:00Z');
  const closed = (extra) => ({
    status: 'closed',
    created_at: '2026-12-02T00:00:00Z',
    closed_at: '2026-12-04T12:00:00Z',
    ...extra,
  });
  const fixture = [
    bead('new', { created_at: '2026-12-05T00:00:00Z', metadata: { seen: 3 }, priority: 1 }),
    bead('older', { created_at: '2026-11-01T00:00:00Z', metadata: { seen: 2 } }),
    bead('p1a', closed({ priority: 1 })),
    bead('p1b', closed({ priority: 1, closed_at: '2026-12-03T00:00:00Z' })),
    bead('dupreason', closed({ priority: 1, close_reason: 'Duplicate of new, fixed.' })),
    bead(
      'duplink',
      closed({ dependencies: [{ depends_on_id: 'OtherTongue-new', type: 'duplicates' }] }),
    ),
    bead('longago', closed({ created_at: '2026-10-01', closed_at: '2026-10-02', priority: 1 })),
    bead('waits', {
      labels: ['web'],
      dependencies: [
        { depends_on_id: 'OtherTongue-new', type: 'blocks' },
        { depends_on_id: 'OtherTongue-p1a', type: 'blocks' },
      ],
    }),
    bead('linked', {
      labels: ['web'],
      dependencies: [{ depends_on_id: 'OtherTongue-new', type: 'discovered-from' }],
    }),
  ];

  test('gives the measures', () => {
    assert.deepEqual(buildReport(fixture, since), {
      since: since.toISOString(),
      newItems: ['dupreason', 'duplink', 'new', 'p1a', 'p1b']
        .map((id) => `OtherTongue-${id}`)
        .sort((a, b) => a.localeCompare(b)),
      seenAgain: [
        { id: 'OtherTongue-new', seen: 3 },
        { id: 'OtherTongue-older', seen: 2 },
      ],
      closedAsDuplicate: ['OtherTongue-duplink', 'OtherTongue-dupreason'],
      blockedBeads: [{ id: 'OtherTongue-waits', blockedBy: ['OtherTongue-new'] }],
      p1DaysToClose: {
        median: 1.8,
        items: [
          { id: 'OtherTongue-p1a', days: 2.5 },
          { id: 'OtherTongue-p1b', days: 1 },
        ],
      },
      wrongData: [{ id: 'OtherTongue-older', problems: ['P3, should be P2'] }],
    });
  });

  test('finds intermittent and repeated items with wrong data', () => {
    const note = 'seen again 2026-12-02 from OtherTongue-work: run 1.';
    const beads = [
      bead('count', { notes: `first\n${note}`, metadata: { seen: 1 }, priority: 2 }),
      bead('low', { notes: `${note}\n${note}`, metadata: { seen: 3 }, priority: 2 }),
      bead('hand', { title: 'Flaky: a test', labels: ['web'], notes: note }),
      bead('good', { title: 'A test fails at random', metadata: { seen: 2 }, priority: 1 }),
      bead('plain'),
      bead('unset', { notes: note, priority: 2 }),
      bead('product', { labels: ['web'], notes: note }),
      bead('old', closed({ title: 'Flaky: fixed', labels: [] })),
    ];
    assert.deepEqual(buildReport(beads, since).wrongData, [
      { id: 'OtherTongue-count', problems: ['seen 1, notes show 2'] },
      {
        id: 'OtherTongue-hand',
        problems: [
          'no tool-debt label',
          'no seen count',
          'seen 1, notes show 2',
          'P3, should be P2',
        ],
      },
      { id: 'OtherTongue-low', problems: ['P2, should be P1'] },
      { id: 'OtherTongue-unset', problems: ['seen 1, notes show 2'] },
    ]);
    assert.match(
      formatReport(buildReport(beads, since)),
      /^Items with a wrong count, label or priority: 4 \(OtherTongue-count: seen 1, /m,
    );
  });

  test('prints them as text and as JSON', () => {
    const text = run(['report', '--since', '2026-12-01'], fakeBd(fixture));
    assert.equal(text.code, EXIT.ok);
    for (const line of [
      /^Tool debt since 2026-12-01$/m,
      /^New items: 5 /m,
      /^Items seen 2 or more times: 2 /m,
      /^Closed as duplicates \(target 0\): 2 /m,
      /^Beads blocked by an open item: 1 /m,
      /^Days to close P1 items: median 1\.8 /m,
    ]) {
      assert.match(text.output, line);
    }
    const bd = fakeBd(fixture);
    const json = run(['report', '--since', '2026-12-01', '--json'], bd);
    assert.equal(JSON.parse(json.output).newItems.length, 5);
    assert.deepEqual(bd.writes(), []);
  });

  test('counts a duplicate of a tool debt bead that has no label', () => {
    const unlabelled = (id, extra) => bead(id, closed({ labels: [], ...extra }));
    const link = (to) => ({ dependencies: [{ depends_on_id: to, type: 'duplicates' }] });
    const beads = [
      bead('debt'),
      bead('other', { labels: [] }),
      unlabelled('linked', link('OtherTongue-debt')),
      unlabelled('reason', { close_reason: 'Duplicate of debt.' }),
      unlabelled('unrelated', link('OtherTongue-other')),
    ];
    assert.deepEqual(buildReport(beads, since).closedAsDuplicate, [
      'OtherTongue-linked',
      'OtherTongue-reason',
    ]);
  });

  test('with no data', () => {
    assert.match(formatReport(buildReport([], since)), /no P1 item closed/);
  });
});

describe('help', () => {
  test('starts with the threshold, in 10 lines or fewer', () => {
    assert.ok(THRESHOLD.split('\n').length <= 10);
    const result = run(['--help'], fakeBd());
    assert.equal(result.code, EXIT.ok);
    assert.equal(result.output, HELP);
    assert.ok(HELP.startsWith(THRESHOLD));
  });

  test('the script runs from the command line', () => {
    const script = fileURLToPath(new URL('./tool-debt.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
    assert.equal(result.status, EXIT.ok, result.stderr);
    assert.equal(result.stdout, HELP);
  });
});

describe('bd process', () => {
  // A stub bd that writes the arguments it got to a file.
  const stub = join(temp, 'bd-stub.mjs');
  const log = join(temp, 'bd-args.json');
  writeFileSync(
    stub,
    `import { writeFileSync } from 'node:fs';
writeFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)));
if (process.argv.includes('missing')) { console.error('not found'); process.exit(1); }
console.log('[]');
`,
  );
  const bd = bdRunner([process.execPath, stub], temp);
  const received = () => JSON.parse(readFileSync(log, 'utf8'));

  test('gets quotes, spaces, newlines and shell characters unchanged', () => {
    const value = 'a "double" and \'single\' quote\nsecond line  $HOME `x` & | > %PATH% \\ end\\';
    bd(['update', 'OtherTongue-x', '--append-notes', value]);
    assert.deepEqual(received(), ['--sandbox', 'update', 'OtherTongue-x', '--append-notes', value]);
  });

  test('gets --readonly for a read', () => {
    bd(['list', '--json']);
    assert.deepEqual(received(), ['--readonly', '--sandbox', 'list', '--json']);
  });

  test('a failure shows the reason', () => {
    assert.throws(() => bd(['show', 'missing']), /bd show failed: not found/);
  });

  test('sync, export and delete commands are refused', () => {
    for (const args of [
      ['dolt', 'push'],
      ['export'],
      ['sync'],
      ['backup'],
      ['delete', 'x'],
      ['close', 'x'],
      ['dep', 'remove', 'a', 'b'],
    ]) {
      assert.throws(() => bd(args), /not on the allowed list/, args.join(' '));
    }
  });
});
