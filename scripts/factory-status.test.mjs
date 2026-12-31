import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { reportEscalatedPrs } from './check-pr-labels.mjs';
import {
  assertReadOnly,
  beadIdForPr,
  beadIdFromBranch,
  beadIdFromCommandLine,
  beadIdFromTitle,
  collect,
  failureReason,
  formatText,
  leftoverFolders,
  mergeProof,
  parseArgs,
  parseNotes,
  parseSince,
  parseStatus,
  stackedOnPr,
} from './factory-status.mjs';

const known = new Map(
  ['ab1', 'ab1.2', 'ab1.45', 'kijr', '4yh', 'zz9.1'].map((id) => [`OtherTongue-${id}`, {}]),
);

const temp = mkdtempSync(join(tmpdir(), 'ot-factory-status-'));
after(() => rmSync(temp, { recursive: true, force: true }));

describe('PR escalation label audit', () => {
  const pr = (number, ...names) => ({
    number,
    url: `https://example.test/pull/${number}`,
    labels: names.map((name) => ({ name })),
  });

  test('lists escalated PRs and ignores ordinary draft and ready PRs', () => {
    const lines = [];
    const exit = reportEscalatedPrs(
      [
        pr(1, 'ready for human'),
        pr(2, 'escalated: not for merge', 'needs native speaker'),
        pr(3, 'agent: working'),
      ],
      (line) => lines.push(line),
    );
    assert.equal(exit, 0);
    assert.deepEqual(lines, ['#2 https://example.test/pull/2 — escalated: not for merge']);
  });

  test('reports all escalation conflicts and returns a failure', () => {
    const lines = [];
    const exit = reportEscalatedPrs(
      [
        pr(1, 'ready for human', 'escalated: not for merge'),
        pr(2, 'escalated: not for merge', 'ready for human'),
      ],
      (line) => lines.push(line),
    );
    assert.equal(exit, 1);
    assert.deepEqual(lines, [
      '#1 https://example.test/pull/1 — CONFLICT: also has "ready for human"',
      '#2 https://example.test/pull/2 — CONFLICT: also has "ready for human"',
    ]);
  });
});

describe('bead id', () => {
  test('from a bead/<id>-<slug> branch', () => {
    assert.equal(beadIdFromBranch('bead/ab1.2-some-slug', known), 'OtherTongue-ab1.2');
    assert.equal(beadIdFromBranch('bead/kijr-fix-main-ci', known), 'OtherTongue-kijr');
    assert.equal(beadIdFromBranch('bead/OtherTongue-4yh-slug', known), 'OtherTongue-4yh');
  });

  test('from a content/<id>-<slug> branch', () => {
    assert.equal(beadIdFromBranch('content/ab1.2-phrases', known), 'OtherTongue-ab1.2');
  });

  test('from a (<id>) title', () => {
    assert.equal(beadIdFromTitle('Fix the thing (zz9.1)', known), 'OtherTongue-zz9.1');
    const pr = { headRefName: 'hotfix', title: 'Fix the thing (zz9.1)' };
    assert.equal(beadIdForPr(pr, known), 'OtherTongue-zz9.1');
  });

  test('the title wins when it names a child of the id in the branch', () => {
    const pr = { headRefName: 'content/ab1-45-phrases', title: 'Add phrases (ab1.45)' };
    assert.equal(beadIdForPr(pr, known), 'OtherTongue-ab1.45');
  });

  test('an unmapped PR gives null, not a guess', () => {
    for (const pr of [
      { headRefName: 'dependabot/npm_and_yarn/vite-8', title: 'Bump vite from 7 to 8' },
      { headRefName: 'bead/review-packet-format', title: 'Change the packet (proposed)' },
      { headRefName: 'main', title: 'Mention (ab1.2) in the middle' },
    ]) {
      assert.equal(beadIdForPr(pr, known), null, pr.headRefName);
    }
  });

  test('without a bead list no source guesses an id', () => {
    assert.equal(beadIdFromBranch('bead/review-packet-format', null), null);
    assert.equal(beadIdFromTitle('Fix it (ab1.2)', null), null);
    assert.equal(beadIdFromCommandLine('codex /build-bead ab1.2', null), null);
  });

  test('from a command line', () => {
    for (const line of [
      'codex exec -C C:/x/OtherTongue-wt/ab1.2 "go"',
      'codex exec -C /x/OtherTongue-wt/stack-ab1.2',
      'codex exec "Implement OtherTongue-ab1.2."',
      'codex "/build-bead ab1.2"',
    ]) {
      assert.equal(beadIdFromCommandLine(line, known), 'OtherTongue-ab1.2', line);
    }
    assert.equal(beadIdFromCommandLine('codex app-server', known), null);
    assert.equal(beadIdFromCommandLine('codex "/build-bead now"', null), null);
  });
});

describe('notes and PR body', () => {
  test('stack markers and the latest worktree path', () => {
    const notes = [
      'stacked on OtherTongue-ab1. stack OtherTongue-ab1.',
      'Worktree: C:/u/OtherTongue-wt/old (factory-managed).',
      'Stack worktree: C:/u/OtherTongue-wt/stack-ab1.',
      'Screenshots: C:/u/OtherTongue-wt/shots',
    ].join('\n');
    assert.deepEqual(parseNotes(notes, known), {
      stackedOn: 'OtherTongue-ab1',
      stackedOnCleared: false,
      stackBottom: false,
      stack: 'OtherTongue-ab1',
      worktreePath: 'C:/u/OtherTongue-wt/stack-ab1',
    });
  });

  test('stack bottom, a cleared marker and a relative path', () => {
    const parsed = parseNotes(
      "stack bottom.\nParent merged, so 'stacked on' is cleared.\nWorktree ../OtherTongue-wt/4yh, branch x",
      known,
    );
    assert.equal(parsed.stackBottom, true);
    assert.equal(parsed.stackedOnCleared, true);
    assert.equal(parsed.stackedOn, null);
    assert.equal(parsed.worktreePath, '../OtherTongue-wt/4yh');
  });

  test('ordinary words are not stack markers', () => {
    const parsed = parseNotes('Put it in the stack text. This is stacked on #76.', known);
    assert.equal(parsed.stack, null);
    assert.equal(parsed.stackedOn, null);
  });

  test('the last set or clear marker wins', () => {
    const set = 'stacked on OtherTongue-ab1.';
    const clear = "Parent merged, so 'stacked on' is cleared.";
    assert.equal(parseNotes(`${set}\n${clear}`, known).stackedOn, null);
    assert.equal(parseNotes(`${set}\n${clear}`, known).stackedOnCleared, true);
    assert.equal(parseNotes(`${clear}\n${set}`, known).stackedOn, 'OtherTongue-ab1');
    assert.equal(parseNotes(`${clear}\n${set}`, known).stackedOnCleared, false);
    assert.equal(parseNotes(`${set} ${clear}`, known).stackedOnCleared, true);
    assert.equal(parseNotes('stacked on ab1 is cleared.', known).stackedOn, null);
    const prose = 'This bead is still stacked on the parent.';
    assert.equal(parseNotes(`${set}\n${prose}`, known).stackedOn, 'OtherTongue-ab1');
    assert.equal(parseNotes(`${clear}\n${prose}`, known).stackedOnCleared, true);
  });

  test('Stacked on #N only at the start of the body', () => {
    assert.equal(stackedOnPr('Stacked on #12 (merge #12 first)\n\n## Review Packet'), 12);
    assert.equal(stackedOnPr('## Review Packet\nStacked on #12'), null);
  });
});

describe('squash-merge proof', () => {
  const merged = [
    { number: 7, headRefName: 'bead/ab1.2-x', headRefOid: 'aaa', baseRefName: 'main' },
  ];

  test('a PR merged to a stack parent does not prove a merge to main', () => {
    const stacked = [{ ...merged[0], baseRefName: 'bead/parent' }];
    assert.deepEqual(mergeProof('bead/ab1.2-x', 'aaa', stacked), {
      tipIsMergedHead: false,
      mergedPr: null,
    });
  });

  test('true when the tip equals the merged head', () => {
    assert.deepEqual(mergeProof('bead/ab1.2-x', 'aaa', merged), {
      tipIsMergedHead: true,
      mergedPr: 7,
    });
  });

  test('false when the branch has other commits', () => {
    assert.deepEqual(mergeProof('bead/ab1.2-x', 'bbb', merged), {
      tipIsMergedHead: false,
      mergedPr: 7,
    });
    assert.deepEqual(mergeProof('bead/kijr-y', 'aaa', merged), {
      tipIsMergedHead: false,
      mergedPr: null,
    });
  });

  test('unknown without the PR list', () => {
    assert.equal(mergeProof('bead/ab1.2-x', 'aaa', null).tipIsMergedHead, null);
  });
});

test('git status leaves out build output', () => {
  const out = [
    ' M src/a.ts',
    'R  new.ts',
    'old.ts',
    '?? notes.txt',
    '?? apps/web/test-results/',
    '!! node_modules/',
    '!! apps/web/dist/',
    '!! apps/site/.astro/',
    '!! apps/web/.svelte-kit/',
    '!! apps/web/public/packs/',
    '!! elsewhere/packs/',
    '!! target/',
    '!! scratchpad/',
    '',
  ].join('\0');
  assert.deepEqual(parseStatus(out), {
    dirty: ['M src/a.ts', 'R new.ts'],
    untracked: ['notes.txt'],
    untrackedBuild: ['apps/web/test-results/'],
    ignored: ['elsewhere/packs/', 'scratchpad/'],
  });
});

test('folders under the factory root that git does not track', () => {
  const root = join(temp, 'leftovers');
  for (const dir of ['tracked', 'leftover', 'parent/nested']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  writeFileSync(join(root, 'a-file.txt'), '');
  const found = leftoverFolders(root, [join(root, 'tracked'), join(root, 'parent', 'nested')]);
  assert.deepEqual(found, [join(root, 'leftover')]);
  assert.deepEqual(leftoverFolders(join(temp, 'absent'), []), []);
});

describe('arguments', () => {
  test('--since takes days or a date', () => {
    const now = new Date('2026-01-10T00:00:00Z');
    assert.equal(parseSince('3d', now).toISOString(), '2026-01-07T00:00:00.000Z');
    assert.equal(parseSince('2026-01-05T12:00:00Z').toISOString(), '2026-01-05T12:00:00.000Z');
    assert.equal(parseSince('2026-01-05').getDate(), 5);
    assert.throws(() => parseSince('yesterday'));
    assert.throws(() => parseSince('2026-13-45'));
  });

  test('unknown options fail', () => {
    assert.throws(() => parseArgs(['--delete']));
    assert.throws(() => parseArgs(['--since']));
    assert.equal(parseArgs(['--text']).text, true);
    assert.equal(parseArgs(['--all-merged']).allMerged, true);
    assert.ok(parseArgs(['--since=2d']).since instanceof Date);
  });

  test('--help documents --since and --text', () => {
    const script = fileURLToPath(new URL('./factory-status.mjs', import.meta.url));
    const r = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.match(r.stdout, /--since/);
    assert.match(r.stdout, /--text/);
  });
});

/** A fake repository: a primary checkout, one worktree, one missing worktree, one leftover. */
function fakeRepo(name) {
  const base = join(temp, name);
  const primary = join(base, 'OtherTongue');
  const root = join(base, 'OtherTongue-wt');
  for (const dir of [primary, join(root, 'ab1.2', '.git-meta'), join(root, 'leftover')]) {
    mkdirSync(dir, { recursive: true });
  }
  const worktrees = [
    `worktree ${primary}\nHEAD 000\nbranch refs/heads/main`,
    `worktree ${join(root, 'ab1.2')}\nHEAD aaa\nbranch refs/heads/bead/ab1.2-x`,
    `worktree ${join(root, 'gone')}\nHEAD ccc\ndetached`,
  ].join('\n\n');
  return { primary, root, worktrees: `${worktrees}\n` };
}

/** A fake command runner. It records each call. `outputs` maps a key to text, or to null. */
function fakeExec(repo, outputs = {}) {
  const calls = [];
  const defaults = {
    'git worktree': repo.worktrees,
    'git status': '!! scratchpad/\0',
    'git rev-parse': join(repo.root, 'ab1.2', '.git-meta'),
    'git for-each-ref': 'bead/ab1.2-x\0aaa\0origin/bead/ab1.2-x\0[gone]\n',
    'bd list': JSON.stringify([
      { id: 'OtherTongue-ab1.2', status: 'in_progress', labels: ['human'], notes: 'stack bottom' },
    ]),
    'gh merged': JSON.stringify([
      {
        number: 7,
        title: 'Do it (ab1.2)',
        headRefName: 'bead/ab1.2-x',
        headRefOid: 'aaa',
        baseRefName: 'main',
        mergedAt: '2026-01-09T00:00:00Z',
      },
      {
        number: 3,
        title: 'Old',
        headRefName: 'old',
        headRefOid: 'ddd',
        mergedAt: '2025-01-01T00:00:00Z',
      },
    ]),
    'gh open': JSON.stringify([
      {
        number: 8,
        title: 'Next',
        headRefName: 'dependabot/x',
        baseRefName: 'main',
        isDraft: true,
        labels: [{ name: 'agent: working' }],
        mergeable: 'MERGEABLE',
        mergeStateStatus: 'CLEAN',
        body: 'Stacked on #7 (merge #7 first)\nsecret-body-text',
      },
    ]),
    'gh run': JSON.stringify([
      {
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'success',
        headSha: 'abcdef012',
        createdAt: '2026-01-09T00:00:00Z',
      },
    ]),
    claude: JSON.stringify([
      { id: 's1', name: 'ab1.2 build', state: 'blocked', waitingFor: 'input', cwd: repo.primary },
      { id: 's2', name: 'another project', state: 'working', cwd: join(temp, 'elsewhere') },
    ]),
    processes: JSON.stringify({
      Name: 'codex.exe',
      ProcessId: 42,
      CommandLine: 'codex exec --token=hunter2 "/build-bead ab1.2"',
    }),
    codex: 'codex 1.0',
    docker: ['ot-pg-ab1', 'robot-other']
      .map((n) => JSON.stringify({ Names: n, State: 'running', Status: 'Up', Image: 'private/x' }))
      .join('\n'),
  };
  const all = { ...defaults, ...outputs };
  const key = (cmd, args) => {
    if (cmd === 'git') return `git ${args[3]}`;
    if (cmd === 'bd') return 'bd list';
    if (cmd === 'gh') return args[0] === 'run' ? 'gh run' : `gh ${args[3]}`;
    if (cmd === 'powershell.exe' || cmd === 'ps') return 'processes';
    return cmd;
  };
  const exec = (cmd, args) => {
    assertReadOnly(cmd, args);
    calls.push([cmd, ...args]);
    const out = all[key(cmd, args)];
    return out === null
      ? { ok: false, reason: 'command not found', stdout: '' }
      : { ok: true, stdout: out };
  };
  return { exec, calls };
}

const now = new Date('2026-01-10T00:00:00Z');

describe('collect', () => {
  test('builds the full report', async () => {
    const repo = fakeRepo('full');
    const { exec } = fakeExec(repo);
    const status = await collect({ now, exec, platform: 'win32' });

    for (const key of [
      'mergedPrs',
      'openPrs',
      'beads',
      'worktrees',
      'branches',
      'sessions',
      'containers',
      'mainCi',
    ]) {
      assert.ok(Array.isArray(status[key]), key);
    }
    assert.deepEqual(status.warnings, []);
    assert.equal(status.factoryRoot, repo.root);
    assert.deepEqual(
      status.mergedPrs.map((p) => [p.number, p.beadId]),
      [[7, 'OtherTongue-ab1.2']],
    );
    assert.equal(status.openPrs[0].beadId, null);
    assert.equal(status.openPrs[0].stackedOnPr, 7);
    assert.equal(status.beads[0].human, true);
    assert.equal(status.beads[0].stackBottom, true);
    assert.deepEqual(status.worktrees[0].ignored, ['scratchpad/']);
    assert.deepEqual(status.worktrees[0].operation, []);
    assert.equal(status.worktrees[1].exists, false);
    assert.equal(status.worktrees[1].dirty, null);
    assert.deepEqual(status.leftoverFolders, [join(repo.root, 'leftover')]);
    assert.equal(status.branches[0].tipIsMergedHead, true);
    assert.equal(status.branches[0].upstreamState, 'gone');
    assert.deepEqual(
      status.sessions.map((s) => [s.tool, s.id ?? s.pid, s.beadId]),
      [
        ['claude', 's1', 'OtherTongue-ab1.2'],
        ['codex', 42, 'OtherTongue-ab1.2'],
      ],
    );
    assert.deepEqual(status.containers, [{ name: 'ot-pg-ab1', state: 'running', status: 'Up' }]);
    assert.equal(status.mainCi[0].conclusion, 'success');

    const printed = JSON.stringify(status) + formatText(status);
    for (const secret of ['hunter2', 'secret-body-text', 'private/x', 'another project']) {
      assert.ok(!printed.includes(secret), secret);
    }
  });

  test('reports in-progress operations even when status is clean', async () => {
    const repo = fakeRepo('operations');
    const gitDir = join(repo.root, 'ab1.2', '.git-meta');
    mkdirSync(join(gitDir, 'rebase-merge'), { recursive: true });
    writeFileSync(join(gitDir, 'MERGE_HEAD'), '');
    writeFileSync(join(gitDir, 'CHERRY_PICK_HEAD'), '');
    const { exec } = fakeExec(repo, { 'git status': '' });
    const status = await collect({ now, exec, platform: 'win32' });
    assert.deepEqual(status.worktrees[0].dirty, []);
    assert.deepEqual(status.worktrees[0].operation, ['rebase', 'merge', 'cherry-pick']);
    assert.match(formatText(status), /rebase, merge, cherry-pick/);
  });

  test('a failed git directory lookup reports operation as unknown', async () => {
    const { exec } = fakeExec(fakeRepo('unknown-operation'), { 'git rev-parse': null });
    const status = await collect({ now, exec, platform: 'win32' });
    assert.equal(status.worktrees[0].operation, null);
    assert.match(formatText(status), /operation unknown/);
  });

  test('a missing git directory reports operation as unknown with a warning', async () => {
    const repo = fakeRepo('missing-git-directory');
    const { exec } = fakeExec(repo, { 'git rev-parse': join(repo.root, 'missing-git-dir') });
    const status = await collect({ now, exec, platform: 'win32' });
    assert.equal(status.worktrees[0].operation, null);
    assert.ok(
      status.warnings.includes('git operations in ab1.2: could not read the git directory'),
    );
  });

  test('a failed bead lookup leaves all mapped ids unknown', async () => {
    const { exec } = fakeExec(fakeRepo('unknown-beads'), { 'bd list': null });
    const status = await collect({ now, exec, platform: 'win32' });
    assert.equal(status.mergedPrs[0].beadId, null);
    assert.equal(status.worktrees[0].beadId, null);
    assert.equal(status.branches[0].beadId, null);
    assert.equal(status.sessions[0].beadId, null);
  });

  test('runs the git commands of all worktrees at the same time', async () => {
    const repo = fakeRepo('parallel');
    mkdirSync(join(repo.root, 'gone'));
    const { exec } = fakeExec(repo);
    let running = 0;
    let most = 0;
    const held = [];
    const slow = async (cmd, args, options) => {
      const inWorktree = cmd === 'git' && ['status', 'rev-parse'].includes(args[3]);
      if (!inWorktree) return exec(cmd, args, options);
      most = Math.max(most, ++running);
      // Hold the calls until all of them started. Then end them in reverse order. A serial
      // run also ends, and fails on the number of calls at one time.
      await new Promise((done) => {
        if (held.push(done) === 1) {
          setImmediate(() =>
            held
              .splice(0)
              .reverse()
              .forEach((release) => release()),
          );
        }
      });
      running--;
      return { ok: false, reason: 'command failed (exit 1)', stdout: '' };
    };
    const status = await collect({ now, exec: slow, platform: 'win32' });
    assert.equal(most, 4);
    assert.deepEqual(
      status.warnings.map((w) => w.split(':')[0]),
      [
        'git status in ab1.2',
        'git directory in ab1.2',
        'git status in gone',
        'git directory in gone',
      ],
    );
  });

  test('reports Windows Codex sessions and excludes helper processes', async () => {
    const processes = JSON.stringify([
      { Name: 'codex-windows-sandbox-service.exe', ProcessId: 10, CommandLine: null },
      { Name: 'codex-code-mode-host.exe', ProcessId: 11, CommandLine: 'codex-code-mode-host.exe' },
      { Name: 'codex.exe', ProcessId: 12, CommandLine: 'codex exec "/build-bead ab1.2"' },
      { Name: 'Codex.exe', ProcessId: 13, CommandLine: 'codex' },
      {
        Name: 'codex-x86_64-pc-windows-msvc.exe',
        ProcessId: 14,
        CommandLine: 'codex-x86_64-pc-windows-msvc.exe exec "/build-bead ab1.2"',
      },
      {
        Name: 'codex-app-server-aarch64-pc-windows-msvc.exe',
        ProcessId: 15,
        CommandLine: 'codex-app-server-aarch64-pc-windows-msvc.exe',
      },
      { Name: 'codex-exec-server.exe', ProcessId: 16, CommandLine: 'codex-exec-server.exe' },
    ]);
    const { exec } = fakeExec(fakeRepo('codex-windows'), { processes, claude: '[]' });
    const status = await collect({ now, exec, platform: 'win32' });
    assert.deepEqual(status.sessions, [
      { tool: 'codex', pid: 12, beadId: 'OtherTongue-ab1.2' },
      { tool: 'codex', pid: 13, beadId: null },
      { tool: 'codex', pid: 14, beadId: 'OtherTongue-ab1.2' },
      { tool: 'codex', pid: 15, beadId: null },
    ]);
  });

  test('reads codex processes from ps on other systems', async () => {
    const repo = fakeRepo('ps');
    const processes = [
      '  11 /usr/bin/codex exec -C /x/OtherTongue-wt/ab1.2',
      '  12 node /usr/lib/node_modules/@openai/codex/bin/codex.js',
      '  13 vim codex-notes.md',
      '  14 /usr/bin/codex-code-mode-host',
      '  15 /opt/codex-x86_64-unknown-linux-musl exec -C /x/OtherTongue-wt/ab1.2',
      '  16 /opt/codex-aarch64-apple-darwin',
      '  17 /opt/codex-app-server',
      '  18 /opt/codex-app-server-aarch64-unknown-linux-musl',
      '  19 /opt/codex-exec-server-x86_64-unknown-linux-musl',
    ].join('\n');
    const { exec } = fakeExec(repo, { processes, claude: '[]' });
    const status = await collect({ now, exec, platform: 'linux' });
    assert.deepEqual(
      status.sessions.map((s) => s.pid),
      [11, 12, 15, 16, 17, 18],
    );
  });

  for (const [tool, outputs, list] of [
    ['claude', { claude: null, processes: '' }, 'sessions'],
    ['codex', { codex: null, processes: '', claude: '[]' }, 'sessions'],
    ['docker', { docker: null }, 'containers'],
  ]) {
    test(`missing ${tool} gives an empty list and a warning`, async () => {
      const { exec } = fakeExec(fakeRepo(`missing-${tool}`), outputs);
      const status = await collect({ now, exec, platform: 'win32' });
      assert.deepEqual(status[list], []);
      assert.deepEqual(status.warnings, [`${tool}: command not found`]);
    });
  }

  test('without gh, bd and status output, values are unknown and not "clean"', async () => {
    const { exec } = fakeExec(fakeRepo('unknown'), {
      'gh merged': null,
      'gh open': 'not json secret-output',
      'gh run': null,
      'bd list': null,
      'git status': null,
    });
    const status = await collect({ now, exec, platform: 'win32' });
    assert.equal(status.branches[0].tipIsMergedHead, null);
    assert.equal(status.worktrees[0].dirty, null);
    assert.equal(status.worktrees[0].beadId, null);
    assert.equal(status.branches[0].beadId, null);
    assert.equal(status.mergedPrs[0]?.beadId ?? null, null);
    assert.deepEqual(status.beads, []);
    assert.equal(status.warnings.length, 5);
    assert.ok(!JSON.stringify(status).includes('secret-output'));
  });
});

test('a process error gives a short reason', () => {
  for (const [error, reason] of [
    [{ code: 'ENOENT' }, 'command not found'],
    [{ code: 3 }, 'command failed (exit 3)'],
    [
      { code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' },
      'could not run (ERR_CHILD_PROCESS_STDIO_MAXBUFFER)',
    ],
    [{ code: null, killed: true, signal: 'SIGTERM' }, 'could not run (ETIMEDOUT)'],
    [{ code: null, killed: false, signal: 'SIGKILL' }, 'could not run (SIGKILL)'],
  ]) {
    assert.equal(failureReason(error), reason);
  }
});

describe('merged PRs that need no action', () => {
  const pr = {
    number: 9,
    title: 'Done (zz9.1)',
    headRefName: 'bead/zz9.1-done',
    headRefOid: 'eee',
    baseRefName: 'main',
    mergedAt: '2026-01-09T00:00:00Z',
  };
  const bead = (id, status, notes) => ({ id: `OtherTongue-${id}`, status, notes });
  let repos = 0;
  const report = async (outputs, options) => {
    const repo = fakeRepo(`merged-${++repos}`);
    const tree = outputs.tree
      ? `\nworktree ${join(repo.root, 'x')}\nHEAD eee\nbranch refs/heads/${outputs.tree}\n`
      : '';
    const { exec } = fakeExec(repo, {
      'git worktree': repo.worktrees + tree,
      'gh merged': JSON.stringify([pr]),
      'gh open': '[]',
      'bd list': JSON.stringify([bead('zz9.1', 'closed')]),
      ...outputs,
    });
    const status = await collect({ now, exec, platform: 'win32', ...options });
    return [status.mergedPrs.map((p) => p.number), status.mergedPrsOmitted];
  };

  test('are omitted and counted, unless all are asked for', async () => {
    assert.deepEqual(await report({}), [[], 1]);
    assert.deepEqual(await report({}, { allMerged: true }), [[9], 0]);
  });

  test('stay while something remains to do', async () => {
    const open = (fields) =>
      JSON.stringify([
        { number: 10, title: 'x', headRefName: 'x', baseRefName: 'main', labels: [], ...fields },
      ]);
    for (const [why, outputs] of [
      ['the bead is open', { 'bd list': JSON.stringify([bead('zz9.1', 'in_progress')]) }],
      ['the bead is unknown', { 'bd list': null }],
      ['a local branch', { 'git for-each-ref': 'bead/zz9.1-done\0eee\0\0\n' }],
      ['another branch of the bead', { 'git for-each-ref': 'bead/zz9.1-retry\0eee\0\0\n' }],
      ['a worktree on its branch', { tree: 'bead/zz9.1-done' }],
      ['a worktree of the bead', { tree: 'bead/zz9.1-retry' }],
      ['an open PR of the bead', { 'gh open': open({ title: 'More (zz9.1)' }) }],
      ['a remote branch', { 'git for-each-ref': 'origin/bead/zz9.1-done\0eee\0\0\n' }],
      ['a PR on its branch', { 'gh open': open({ baseRefName: 'bead/zz9.1-done' }) }],
      ['a PR stacked on it', { 'gh open': open({ body: 'Stacked on #9' }) }],
      [
        'a bead stacked on it',
        {
          'bd list': JSON.stringify([
            bead('zz9.1', 'closed'),
            bead('ab1', 'open', 'stacked on OtherTongue-zz9.1.'),
          ]),
        },
      ],
    ]) {
      assert.deepEqual(await report(outputs), [[9], 0], why);
    }
  });

  test('all stay without the open PRs or the branches', async () => {
    assert.deepEqual(await report({ 'gh open': null }), [[9], 0]);
    assert.deepEqual(await report({ 'git for-each-ref': null }), [[9], 0]);
  });
});

describe('read-only', () => {
  test('collect runs only read commands', async () => {
    const { exec, calls } = fakeExec(fakeRepo('calls'));
    await collect({ now, exec, platform: 'win32' });
    const subcommands = new Set(
      calls.map(([cmd, ...args]) => {
        if (cmd === 'git') return `git ${args[3]}`;
        if (cmd === 'bd') return `bd ${args[4]}`;
        if (cmd === 'powershell.exe') return cmd;
        return `${cmd} ${args[0]}`;
      }),
    );
    assert.deepEqual([...subcommands].sort(), [
      'bd list',
      'claude agents',
      'docker ps',
      'gh pr',
      'gh run',
      'git for-each-ref',
      'git rev-parse',
      'git status',
      'git worktree',
      'powershell.exe',
    ]);
  });

  test('write commands are rejected', () => {
    const git = ['--no-optional-locks', '-c', 'core.fsmonitor=false'];
    const bd = ['--readonly', '--sandbox', '--dolt-auto-commit', 'off'];
    for (const [cmd, ...args] of [
      ['git', ...git, 'worktree', 'remove', 'x'],
      ['git', ...git, 'worktree', 'prune'],
      ['git', ...git, 'branch', '-D', 'x'],
      ['git', ...git, 'fetch', '--prune'],
      ['git', ...git, 'push'],
      ['git', 'status'],
      ['bd', ...bd, 'close', 'x'],
      ['bd', ...bd, 'update', 'x'],
      ['bd', ...bd, 'export'],
      ['bd', ...bd, 'dolt', 'push'],
      ['bd', 'list'],
      ['gh', 'pr', 'merge', '1'],
      ['gh', 'pr', 'close', '1'],
      ['gh', 'api', '-X', 'DELETE', 'x'],
      ['docker', 'rm', 'ot-x'],
      ['claude', '--bg', 'x'],
      ['codex', 'exec', 'x'],
      ['powershell.exe', '-Command', 'Remove-Item x'],
      ['rm', '-rf', 'x'],
    ]) {
      assert.throws(() => assertReadOnly(cmd, args), /read-only/, [cmd, ...args].join(' '));
    }
  });

  test('every process starts in the checked runner and no file is written', () => {
    const source = readFileSync(new URL('./factory-status.mjs', import.meta.url), 'utf8');
    const runner = source.slice(source.indexOf('function start('), source.indexOf('// Parsers'));
    assert.match(runner, /check\(cmd, args\);/);
    assert.match(runner, /check = assertReadOnly/);
    const spawns = (text) => text.match(/\b(start|execFile)\(/g)?.length ?? 0;
    assert.equal(spawns(source), spawns(runner));
    assert.doesNotMatch(source, /\b(exec(?!File\()[A-Z]\w*|spawn\w*)\(/);
    assert.doesNotMatch(source, /\b(writeFile|appendFile|rm|rmdir|unlink|mkdir|rename)(Sync)?\(/);
  });
});
