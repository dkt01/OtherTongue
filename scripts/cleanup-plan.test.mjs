import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';

import {
  afterMergeDoubt,
  assertPlanCommand,
  containerBeads,
  factoryMentions,
  formatText,
  namesBead,
  parseArgs,
  plan,
  TEXT_LIMIT,
  WINDOWS_EXITED,
} from './cleanup-plan.mjs';
// The tests of the apply mode run with these tests: `npm run test:scripts` lists this file.
import './cleanup-apply.test.mjs';

const temp = mkdtempSync(join(tmpdir(), 'ot-cleanup-plan-'));
after(() => rmSync(temp, { recursive: true, force: true }));

const now = new Date('2026-01-10T00:00:00Z');
const ID = 'OtherTongue-ab1';
const BRANCH = 'bead/ab1-x';
/** A made-up value on a command line. No output can hold it. */
const PRIVATE = 'zq9-private-value';
let cases = 0;

/**
 * A repository with one finished bead `ab1`: a merged PR, a worktree, a local and a remote
 * branch, a container and an image. Each test changes one fact.
 */
function scenario(change = () => {}) {
  const base = join(temp, `case-${++cases}`);
  const primary = join(base, 'OtherTongue');
  const root = join(base, 'OtherTongue-wt');
  const tree = join(root, 'ab1');
  const gitDir = join(base, 'gitdir');
  for (const dir of [primary, tree, gitDir]) mkdirSync(dir, { recursive: true });

  const world = {
    base,
    primary,
    root,
    tree,
    gitDir,
    beads: [
      {
        id: ID,
        status: 'closed',
        notes: `Worktree (factory managed): ${tree}`,
        acceptance_criteria: 'The script prints a list.',
      },
    ],
    worktrees: [
      { path: primary, head: 'm0', branch: 'main' },
      { path: tree, head: 'aaa', branch: BRANCH },
    ],
    merged: [
      {
        number: 7,
        title: 'Done (ab1)',
        headRefName: BRANCH,
        headRefOid: 'aaa',
        baseRefName: 'main',
        mergedAt: '2026-01-09T00:00:00Z',
      },
    ],
    open: [],
    status: '',
    refs: `${BRANCH}\0aaa\0\0\n`,
    inMain: '',
    remote: `aaa\trefs/heads/${BRANCH}\n`,
    agents: [],
    processes: [],
    /** The ids of the ended processes. */
    exited: [],
    containers: ['ot-ab1-db'],
    tags: 'ab1\n',
    failing: [],
    env: {},
  };
  change(world);

  const calls = [];
  const exec = async (cmd, args) => {
    calls.push([cmd, ...args]);
    assertPlanCommand(cmd, args);
    let name = cmd;
    if (cmd === 'git') name = `git ${args.includes('--merged') ? 'merged' : args[3]}`;
    if (cmd === 'gh') name = args[0] === 'pr' ? `gh ${args[3]}` : 'gh run';
    if (cmd === 'docker') name = `docker ${args[0]}`;
    // The process list and the Codex check use the same program on Windows.
    const exitedCheck = cmd === 'powershell.exe' && args[3].includes('HasExited');
    if (exitedCheck) name = 'exited check';
    const all = cmd === 'powershell.exe' && !exitedCheck && !args[3].includes('codex');
    if ((all && world.failing.includes('all processes')) || world.failing.includes(name))
      return { ok: false, reason: 'command not found', stdout: '' };
    const outputs = {
      'git worktree': () =>
        world.worktrees
          .map(
            (w) =>
              `worktree ${w.path}\nHEAD ${w.head}\n` +
              (w.branch ? `branch refs/heads/${w.branch}\n` : 'detached\n'),
          )
          .join('\n'),
      'git status': () => world.status,
      'git rev-parse': () => `${world.gitDir}\n`,
      'git for-each-ref': () => world.refs,
      'git merged': () => world.inMain,
      'git ls-remote': () => world.remote,
      'gh merged': () => JSON.stringify(world.merged),
      'gh open': () => JSON.stringify(world.open),
      'gh run': () => '[]',
      bd: () => JSON.stringify(world.beads),
      claude: () => JSON.stringify(world.agents),
      codex: () => 'codex 1',
      'docker ps': () =>
        world.containers
          .map((Names) => JSON.stringify({ Names, State: 'exited', Status: 'Exited' }))
          .join('\n'),
      'docker image': () => world.tags,
      ps: () =>
        args.includes('pid=,args=')
          ? world.processes.map((p) => `${p.ProcessId} ${p.CommandLine}`).join('\n')
          : world.ps,
      'exited check': () => JSON.stringify(world.exited),
      'powershell.exe': () =>
        JSON.stringify(
          args[3].includes('codex')
            ? world.processes.filter((p) => p.Name.startsWith('codex'))
            : world.processes,
        ),
    };
    return { ok: true, stdout: outputs[name]() };
  };
  const run = (platform = 'win32') =>
    plan({ now, exec, platform, repoDir: primary, env: world.env, pid: 999 });
  return { world, run, calls };
}

const proc = (ProcessId, CommandLine, extra) => ({
  Name: 'node.exe',
  ProcessId,
  ParentProcessId: 1,
  Start: '2026-01-01T00:00:00Z',
  CpuSeconds: 3,
  CommandLine,
  ...extra,
});

const only = (list) => {
  assert.equal(list.length, 1);
  return list[0];
};

/** Asserts that the worktree stays for this reason. */
async function keepsWorktree(change, reason) {
  const data = await scenario(change).run();
  const item = only(data.worktrees);
  assert.equal(item.status, 'fail', JSON.stringify(item));
  assert.match(item.reason, reason);
}

/** The finished bead as the bottom of a stack, with an open child. */
function stack(childNotes) {
  return scenario((w) => {
    const path = join(w.root, 'stack-ab1');
    mkdirSync(path);
    w.worktrees[1].path = path;
    w.beads[0].notes = `stack bottom; stack ab1. Worktree: ${path}`;
    w.beads.push({ id: 'OtherTongue-ab1.2', status: 'open', notes: childNotes });
    w.tags = 'stack-ab1\n';
  });
}

describe('a finished bead', () => {
  test('every item passes and names what an apply mode deletes', async () => {
    const { world, run } = scenario();
    const data = await run();
    for (const key of ['worktrees', 'localBranches', 'remoteBranches', 'containers', 'images']) {
      assert.equal(only(data[key]).status, 'pass', `${key}: ${only(data[key]).reason}`);
    }
    assert.deepEqual(data.close, []);
    assert.deepEqual(data.warnings, []);
    const text = formatText(data);
    for (const name of [
      world.tree,
      BRANCH,
      `origin ${BRANCH}`,
      'ot-ab1-db',
      'ot-compose-caddy-test:ab1',
    ]) {
      assert.ok(text.includes(name), name);
    }
  });
});

describe('a worktree is kept', () => {
  test('but a missing folder is pruned, if the sources are known', async () => {
    const gone = (w) => rmSync(w.tree, { recursive: true });
    const item = only((await scenario(gone).run()).worktrees);
    assert.equal(item.status, 'pass');
    assert.equal(item.action, 'git worktree remove');
    await keepsWorktree((w) => {
      gone(w);
      w.failing.push('bd');
    }, /source unknown/);
  });
  test('without a merge proof for its tip', async () => {
    await keepsWorktree((w) => (w.worktrees[1].head = 'bbb'), /no merge proof for the tip/);
    await keepsWorktree((w) => {
      w.merged = [];
      w.failing.push('git merged');
    }, /merge proof unknown/);
  });
  test('when its folder has the name of an open bead', () =>
    keepsWorktree((w) => {
      w.beads.push({ id: 'OtherTongue-cd2', status: 'closed' });
      w.worktrees[1].branch = 'bead/cd2-y';
      w.beads[0].status = 'open';
    }, /ab1 is open/));
  test('for a done session that still has a process', () =>
    keepsWorktree(
      (w) => (w.agents = [{ id: 's1', pid: 4, name: 'ab1', state: 'done', cwd: w.primary }]),
      /live claude session s1/,
    ));
  test('for an open bead', () =>
    keepsWorktree((w) => (w.beads[0].status = 'in_progress'), /ab1 is in_progress/));
  test('for an unknown bead', () =>
    keepsWorktree((w) => (w.worktrees[1].branch = 'topic'), /bead of the worktree is unknown/));
  test('outside the factory root', () =>
    keepsWorktree((w) => {
      w.worktrees[1].path = join(w.root, 'deep', 'ab1');
      mkdirSync(w.worktrees[1].path, { recursive: true });
    }, /not a direct child/));
  test('without a note that records it', () =>
    keepsWorktree((w) => (w.beads[0].notes = ''), /no bead note records it/));
  test('when the host manages it', () =>
    keepsWorktree(
      (w) => (w.beads[0].notes = `Worktree (host-managed): ${w.tree}`),
      /no bead note records it/,
    ));
  test('with changed files', () =>
    keepsWorktree((w) => (w.status = ' M a.txt\0'), /1 changed files/));
  test('with untracked files', () =>
    keepsWorktree((w) => (w.status = '?? a.txt\0'), /1 untracked files/));
  test('with an unknown git state', () =>
    keepsWorktree((w) => w.failing.push('git status'), /git state unknown/));
  test('during a git operation', () =>
    keepsWorktree((w) => writeFileSync(join(w.gitDir, 'MERGE_HEAD'), 'x'), /merge in progress/));
  test('with a detached HEAD', () =>
    keepsWorktree((w) => {
      const path = join(w.root, 'stack-ab1');
      mkdirSync(path);
      w.worktrees[1] = { path, head: 'aaa', branch: null };
      w.tags = '';
      w.beads[0].notes = `Worktree: ${path}`;
    }, /detached HEAD/));
  test('with an ignored file that no command makes again', () =>
    keepsWorktree((w) => (w.status = '!! .env\0'), /ignored files: \.env/));
  test('but not for scratchpad/ and generated files', async () => {
    const data = await scenario((w) => {
      w.status = '!! scratchpad/\0!! packages/api-client/openapi.json\0!! a.tsbuildinfo\0';
    }).run();
    const item = only(data.worktrees);
    assert.equal(item.status, 'pass', item.reason);
    assert.equal(item.archiveScratchpad, true);
  });
  for (const [why, session] of [
    ['its name', () => ({ name: 'ab1 build' })],
    ['its folder', (w) => ({ name: 'x', cwd: w.tree })],
    ['the bead notes', () => ({ name: 'x', sessionId: 'feed-1' })],
  ]) {
    test(`for a live session found by ${why}`, () =>
      keepsWorktree((w) => {
        w.beads[0].notes += '\ndispatched claude session feed-1';
        w.agents = [{ id: 's1', state: 'working', cwd: w.primary, ...session(w) }];
      }, /live claude session s1/));
  }
  test('but not for a done session or the own session', async () => {
    const data = await scenario((w) => {
      w.env = { CLAUDE_CODE_SESSION_ID: 'me' };
      w.agents = [
        { id: 's1', name: 'ab1', state: 'done', cwd: w.primary },
        { id: 's2', sessionId: 'me', name: 'ab1', state: 'working', cwd: w.primary },
      ];
    }).run();
    assert.equal(only(data.worktrees).status, 'pass');
  });
  test('for a codex session of the bead', () =>
    keepsWorktree((w) => {
      w.processes = [proc(5, 'codex exec build-bead ab1', { Name: 'codex.exe' })];
    }, /live codex process 5/));
  test('as a judgment for a codex process with no bead', async () => {
    const data = await scenario((w) => {
      w.processes = [proc(5, 'codex exec', { Name: 'codex.exe' })];
    }).run();
    assert.equal(only(data.worktrees).status, 'judgment');
    assert.equal(only(data.images).status, 'pass');
    assert.deepEqual(data.codexProcesses, [{ pid: 5, bead: null, daemon: false, ended: false }]);
    assert.match(formatText(data), /Codex processes: 5 \(no bead\)$/m);
  });
  test('but not for app-server daemons, which are not sessions even if they name the bead', async () => {
    const { world, run } = scenario((w) => {
      w.processes = [
        proc(5, 'codex app-server', { Name: 'codex.exe' }),
        proc(6, 'codex.exe app-server daemon pid-update-loop', { Name: 'codex.exe' }),
        proc(7, 'codex -c k=v app-server --x OtherTongue-ab1', { Name: 'codex.exe' }),
      ];
    });
    world.processes.push(proc(10, `node ${join(world.root, 'cd2', 'a.js')}`));
    world.beads.push({ id: 'OtherTongue-cd2', status: 'closed' });
    const data = await run();
    assert.equal(only(data.worktrees).status, 'pass', only(data.worktrees).reason);
    assert.equal(only(data.images).status, 'pass', only(data.images).reason);
    assert.equal(only(data.processes).status, 'pass', only(data.processes).reason);
    assert.ok(data.codexProcesses.every((p) => p.daemon));
    const text = formatText(data);
    assert.match(text, /5 \(no bead, daemon\), 6 \(no bead, daemon\), 7 \(ab1, daemon\)/);
    // A rogue process that passes still needs a yes from the human.
    assert.match(text, /Stop processes \(ask the human first\) \(1 of 1\)/);
  });
  test('for an app-server daemon that names the folder', () =>
    keepsWorktree((w) => {
      const line = `codex app-server --cwd ${join(w.tree, 'x')}`;
      w.processes = [proc(5, line, { Name: 'codex.exe' })];
    }, /process 5 names the folder/));
  test('for a process that names the folder', () =>
    keepsWorktree((w) => {
      w.processes = [proc(5, `node ${join(w.tree, 'server.js')}`)];
    }, /process 5 names the folder/));
  test('for a stack with a layer that is not closed', async () => {
    const data = await stack('stacked on OtherTongue-ab1. stack ab1').run();
    assert.match(only(data.worktrees).reason, /ab1\.2 is open/);
  });
  for (const [why, notes] of [
    [
      'a cleared note',
      'stacked on OtherTongue-ab1. stack ab1\nstacked on OtherTongue-ab1 is cleared',
    ],
    ['no stack note', ''],
  ]) {
    test(`for an open layer with ${why} that the stack worktree has checked out`, async () => {
      const world = stack(notes);
      world.world.worktrees[1].branch = 'bead/ab1.2-y';
      world.world.processes = [proc(5, `node ${join(world.world.root, 'stack-ab1', 'a.js')}`)];
      const data = await world.run();
      assert.match(only(data.worktrees).reason, /ab1\.2 is open/);
      assert.match(only(data.images).reason, /ab1\.2 is open/);
      assert.match(only(data.processes).reason, /ab1\.2 is open/);
    });
  }
  test('for a stack worktree on a branch that names no bead', async () => {
    const world = stack('');
    world.world.worktrees[1].branch = 'topic';
    assert.match(only((await world.run()).worktrees).reason, /bead of the worktree is unknown/);
  });
  test('for an open PR of a stack layer', async () => {
    const world = stack('stack ab1');
    world.world.beads[1].status = 'closed';
    world.world.open = [
      {
        number: 9,
        title: 'x (ab1.2)',
        headRefName: 'bead/ab1.2-y',
        baseRefName: 'main',
        labels: [],
      },
    ];
    const data = await world.run();
    assert.match(only(data.worktrees).reason, /stack layer PR #9 is open/);
    assert.match(only(data.images).reason, /stack layer PR #9 is open/);
  });
  test('but not for a child that was cleared from the stack', async () => {
    const data = await stack(
      'stacked on OtherTongue-ab1. stack ab1\nstacked on OtherTongue-ab1 is cleared',
    ).run();
    assert.equal(only(data.worktrees).status, 'pass', only(data.worktrees).reason);
    assert.equal(only(data.images).status, 'pass', only(data.images).reason);
  });
});

describe('unknown sources', () => {
  for (const source of ['bd', 'gh merged', 'gh open', 'git for-each-ref']) {
    test(`without ${source}, nothing passes`, async () => {
      const data = await scenario((w) => w.failing.push(source)).run();
      assert.ok(data.warnings.length);
      for (const key of [
        'close',
        'worktrees',
        'localBranches',
        'remoteBranches',
        'containers',
        'images',
      ]) {
        for (const item of data[key]) assert.equal(item.status, 'fail', `${key} ${item.name}`);
      }
    });
  }

  test('without the sessions, worktrees and images stay', async () => {
    const data = await scenario((w) => w.failing.push('claude')).run();
    assert.match(only(data.worktrees).reason, /sessions unknown/);
    assert.equal(only(data.images).status, 'fail');
    assert.equal(only(data.containers).status, 'pass');
  });

  test('without the sessions, no bead passes to close', async () => {
    for (const source of ['claude', 'powershell.exe']) {
      const data = await scenario((w) => {
        w.beads[0].status = 'in_progress';
        w.failing.push(source);
      }).run();
      assert.equal(only(data.close).status, 'fail');
      assert.match(only(data.close).reason, /sessions unknown/);
    }
  });

  test('without the process list, processes are unknown and worktrees stay', async () => {
    // The codex check uses the same program, so it fails too.
    const data = await scenario((w) => w.failing.push('powershell.exe')).run();
    assert.equal(data.processes, null);
    assert.equal(only(data.worktrees).status, 'fail');
    assert.match(formatText(data), /Stop processes.*: unknown/);
  });

  test('a source that does not answer gives unknown, not none', async () => {
    const data = await scenario((w) =>
      w.failing.push('docker ps', 'docker image', 'git ls-remote'),
    ).run();
    for (const key of ['remoteBranches', 'containers', 'images'])
      assert.equal(data[key], null, key);
    const text = formatText(data);
    assert.match(text, /Delete remote branches: unknown/);
    assert.match(text, /Remove containers: unknown/);
    assert.match(text, /Remove images: unknown/);
    assert.match(text, /git ls-remote: command not found/);
  });

  test('when only the process list fails, worktrees stay', async () => {
    const data = await scenario((w) => w.failing.push('all processes')).run();
    assert.equal(data.processes, null);
    assert.equal(only(data.worktrees).reason, 'processes unknown');
  });

  for (const source of ['bd', 'gh merged']) {
    test(`without ${source}, a process stays`, async () => {
      const data = await scenario((w) => {
        w.failing.push(source);
        w.processes = [proc(10, `node ${join(w.root, 'ab1', 'a.js')}`)];
      }).run();
      assert.match(only(data.processes).reason, /source unknown/);
    });
  }

  test('the limit of the merged PRs is not an unknown source', async () => {
    const data = await scenario((w) => {
      const old = { ...w.merged[0], headRefName: 'other', mergedAt: '2025-01-01T00:00:00Z' };
      w.merged.push(...Array.from({ length: 999 }, (_, i) => ({ ...old, number: 100 + i })));
      w.remote += 'ccc\trefs/heads/bead/ab1-old\n';
    }).run();
    assert.match(data.warnings.join(), /only the newest 1000/);
    assert.equal(only(data.worktrees).status, 'pass', only(data.worktrees).reason);
    assert.deepEqual(
      data.remoteBranches.map((b) => b.status),
      ['pass', 'fail'],
    );
  });
});

describe('branches', () => {
  const kept = async (key, change, reason) => {
    const item = only((await scenario(change).run())[key]);
    assert.equal(item.status, 'fail', JSON.stringify(item));
    assert.match(item.reason, reason);
  };

  test('a local branch stays for each reason', async () => {
    await kept('localBranches', (w) => (w.beads[0].status = 'open'), /is open/);
    await kept('localBranches', (w) => (w.refs = 'bead/zzz-x\0aaa\0\0\n'), /unknown/);
    await kept('localBranches', (w) => (w.status = ' M a\0'), /checked out in ab1/);
    // Without a worktree, so that the branch has its own reason.
    const unproved = (w) => {
      w.merged = [];
      w.worktrees.pop();
    };
    await kept('localBranches', unproved, /no merge proof/);
    await kept(
      'localBranches',
      (w) => {
        w.merged = [];
        w.worktrees.pop();
        w.failing.push('git merged');
      },
      /merge proof unknown/,
    );
  });

  test('a local branch in origin/main passes', async () => {
    const data = await scenario((w) => {
      w.merged = [];
      w.inMain = `${BRANCH}\n`;
    }).run();
    assert.equal(only(data.localBranches).proof, 'tip is in origin/main');
  });

  test('a remote branch stays for each reason', async () => {
    await kept('remoteBranches', (w) => (w.beads[0].status = 'open'), /is open/);
    await kept('remoteBranches', (w) => (w.remote = 'aaa\trefs/heads/bead/zzz\n'), /unknown/);
    await kept('remoteBranches', (w) => (w.remote = `bbb\trefs/heads/${BRANCH}\n`), /not the head/);
    for (const pr of [{ baseRefName: BRANCH, headRefName: 'y' }, { headRefName: BRANCH }]) {
      await kept(
        'remoteBranches',
        (w) => (w.open = [{ number: 8, title: 'y', baseRefName: 'main', labels: [], ...pr }]),
        /open PR #8/,
      );
    }
  });
});

describe('containers and images', () => {
  test('a container name matches a whole bead id', () => {
    const ids = ['6l7.1', '6l7.10', 'uei.5', 'cdta.7', 'cdta.73.5', '6l7.271.2'].map(
      (id) => `OtherTongue-${id}`,
    );
    const beads = (name) => containerBeads(name, ids).map((id) => id.slice(12));
    assert.deepEqual(beads('ot-6l7.1-db'), ['6l7.1']);
    assert.deepEqual(beads('ot-uei.53-db'), []);
    assert.deepEqual(beads('ot-pg-cdta-73-5'), ['cdta.73.5']);
    assert.deepEqual(beads('ot-pg-6l7-271-2f'), ['6l7.271.2']);
    assert.deepEqual(beads('ot-mail-uei-5'), ['uei.5']);
  });

  test('a container stays when its name can mean two beads', async () => {
    const data = await scenario((w) => {
      w.beads.push({ id: 'OtherTongue-pg', status: 'closed' });
      w.containers = ['ot-pg-ab1'];
    }).run();
    assert.match(only(data.containers).reason, /two beads/);
  });

  test('a container stays without one closed bead', async () => {
    for (const [change, reason] of [
      [(w) => (w.containers = ['ot-postgres']), /names no bead/],
      [(w) => (w.beads[0].status = 'open'), /is open/],
    ]) {
      assert.match(only((await scenario(change).run()).containers).reason, reason);
    }
  });

  test('an image stays for each reason', async () => {
    for (const [change, reason] of [
      [(w) => (w.tags = 'zzz\n'), /names no bead/],
      [(w) => (w.beads[0].status = 'open'), /is open/],
      [(w) => (w.status = ' M a\0'), /worktree folder exists/],
      [
        (w) => {
          w.worktrees.pop();
          rmSync(w.tree, { recursive: true });
          w.agents = [{ id: 's1', name: 'ab1', state: 'working', cwd: w.primary }];
        },
        /live claude session/,
      ],
    ]) {
      assert.match(only((await scenario(change).run()).images).reason, reason);
    }
  });
});

describe('beads to close', () => {
  const metadata = { result: 'ready', result_pr: 7, result_after_merge: 'none' };
  const open = (change) =>
    scenario((w) => {
      Object.assign(w.beads[0], { status: 'in_progress', metadata });
      change?.(w);
    }).run();

  test('passes only with a record that no step is left', async () => {
    assert.equal(only((await open()).close).status, 'pass');
    assert.equal(only((await open((w) => delete w.beads[0].metadata)).close).status, 'judgment');
  });

  test('needs judgment if a step can be left', () => {
    const bead = { acceptance_criteria: 'It works.', metadata };
    assert.equal(afterMergeDoubt(bead, 7), null);
    assert.match(afterMergeDoubt(bead, 8), /no result record/);
    const steps = { ...metadata, result_after_merge: 'steps' };
    assert.match(afterMergeDoubt({ ...bead, metadata: steps }, 7), /lists steps/);
    for (const text of [
      'After the merge, run it.',
      'The release has the file.',
      'The native speaker agrees.',
      'CI on main is green.',
    ]) {
      assert.match(afterMergeDoubt({ ...bead, acceptance_criteria: text }, 7), /criterion/, text);
    }
  });

  test('stays for each reason', async () => {
    const other = { number: 8, title: 'More (ab1)', headRefName: 'y', baseRefName: 'main' };
    for (const [change, reason] of [
      [(w) => (w.beads[0].status = 'deferred'), /status is deferred/],
      [(w) => (w.merged[0].baseRefName = 'bead/other'), /did not merge into main/],
      [(w) => (w.beads[0].labels = ['human']), /label human/],
      [(w) => (w.open = [{ ...other, labels: [] }]), /PR #8 is open/],
    ]) {
      const item = only((await open(change)).close);
      assert.equal(item.status, 'fail');
      assert.match(item.reason, reason);
    }
  });

  test('needs judgment for a note about open work or a stack marker', async () => {
    for (const [note, reason] of [
      ['cleanup: PR #7 merged. Still open: the release.', /Still open/],
      ['stacked on OtherTongue-ab1.2', /stack marker/],
    ]) {
      const data = await open((w) => {
        w.beads[0].notes += `\n${note}`;
        w.beads.push({ id: 'OtherTongue-ab1.2', status: 'closed' });
      });
      assert.equal(only(data.close).status, 'judgment');
      assert.match(only(data.close).reason, reason);
      assert.equal(only(data.close).bead, ID);
    }
  });
});

describe('processes', () => {
  test('a process of a closed bead is rogue, with its children', async () => {
    const data = await scenario((w) => {
      w.agents = [{ id: 'old', name: 'ab1', state: 'done' }];
      w.processes = [
        proc(10, `node ${join(w.root, 'ab1', 'vite.js')} --token=${PRIVATE} PASSWORD=${PRIVATE}`),
        proc(11, `node worker ${PRIVATE}`, { ParentProcessId: 10 }),
        proc(12, 'node older', { ParentProcessId: 10, Start: '2025-01-01T00:00:00Z' }),
      ];
    }).run();
    assert.deepEqual(
      data.processes.map((p) => [p.pid, p.status, p.bead]),
      [
        [10, 'pass', ID],
        [11, 'pass', ID],
      ],
    );
    assert.deepEqual(data.processes[0].doneSessions, ['old']);
    for (const output of [formatText(data), JSON.stringify(data)]) {
      assert.ok(!output.includes(PRIVATE));
    }
  });

  test('a process stays for an open bead, an unknown folder or a live session', async () => {
    for (const [change, folder, reason] of [
      [(w) => (w.beads[0].status = 'open'), 'ab1', /is open/],
      [() => {}, 'ab1-screenshots', /identifies no bead/],
      [(w) => (w.agents = [{ id: 's1', name: 'ab1', state: 'idle' }]), 'ab1', /live claude/],
    ]) {
      const data = await scenario((w) => {
        change(w);
        w.processes = [proc(10, `node ${join(w.root, folder, 'a.js')}`)];
      }).run();
      assert.match(only(data.processes).reason, reason);
    }
  });

  test('an ended process is not rogue and has one report line', async () => {
    const { run } = scenario((w) => {
      w.processes = [
        proc(10, `node ${join(w.root, 'ab1', 'a.js')} --token=${PRIVATE}`),
        proc(11, `node worker ${PRIVATE}`, { ParentProcessId: 10 }),
      ];
      w.exited = [10, 999_999];
    });
    const data = await run();
    // Its child runs, so the child is still rogue.
    assert.deepEqual(
      data.processes.map((p) => [p.pid, p.status]),
      [[11, 'pass']],
    );
    assert.deepEqual(
      data.endedProcesses.map((p) => [p.pid, p.bead]),
      [[10, ID]],
    );
    const text = formatText(data);
    const lines = text.split('\n').filter((line) => line.includes('10 node.exe'));
    assert.equal(lines.length, 1);
    assert.match(lines[0], /ended, Windows still lists it; a restart clears it/);
    assert.doesNotMatch(lines[0], /\b(pass|judgment|fail)\b/);
    assert.ok(!text.includes(PRIVATE));
  });

  test('an ended process of an open bead is not a kept item', async () => {
    const data = await scenario((w) => {
      w.beads[0].status = 'open';
      w.processes = [proc(10, `node ${join(w.tree, 'a.js')}`)];
      w.exited = [10];
    }).run();
    assert.deepEqual(data.processes, []);
    assert.equal(only(data.endedProcesses).pid, 10);
  });

  test('a process that has not ended, or has no readable state, counts as running', async () => {
    for (const [change, warnings] of [
      [(w) => (w.exited = []), []],
      [(w) => w.failing.push('exited check'), ['ended processes: command not found']],
      [(w) => (w.exited = { Id: 10 }), ['ended processes: could not read the output']],
    ]) {
      const data = await scenario((w) => {
        w.processes = [proc(10, `node ${join(w.tree, 'a.js')}`)];
        w.exited = [10];
        change(w);
      }).run();
      assert.equal(only(data.processes).status, 'pass');
      assert.deepEqual(data.warnings, warnings);
      assert.deepEqual(data.endedProcesses, []);
      assert.equal(only(data.worktrees).reason, 'process 10 names the folder');
    }
  });

  test('a worktree that an ended process names stays, with this reason', async () => {
    const holds = (w) => {
      w.processes = [proc(10, `node ${join(w.tree, 'a.js')}`)];
      w.exited = [10];
    };
    await keepsWorktree(holds, /^ended process 10 still names the folder: a restart clears it$/);
    await keepsWorktree((w) => {
      holds(w);
      w.processes.push(proc(11, `node ${join(w.tree, 'b.js')}`));
    }, /^process 11 names the folder$/);
    await keepsWorktree((w) => {
      w.processes = [proc(10, `node ${w.root}/$X/a.js`)];
      w.exited = [10];
    }, /^ended process 10 has a path that cannot be read$/);
  });

  test('an ended Codex process is not a live session', async () => {
    // The first names no factory root, so only the Codex process asks for the ended check.
    for (const [line, bead, label] of [
      ['codex exec', null, 'no bead'],
      ['codex exec build-bead ab1', 'OtherTongue-ab1', 'ab1'],
    ]) {
      const data = await scenario((w) => {
        w.processes = [proc(5, line, { Name: 'codex.exe' })];
        w.exited = [5];
      }).run();
      assert.equal(only(data.worktrees).status, 'pass', only(data.worktrees).reason);
      assert.deepEqual(data.codexProcesses, [{ pid: 5, bead, daemon: false, ended: true }]);
      assert.ok(formatText(data).includes(`Codex processes: 5 (${label}, ended)`));
    }
  });

  test('the ended check is only for Windows, and only if it is needed', async () => {
    for (const [processes, platform] of [
      [[proc(10, 'node server.js')], 'win32'],
      [[], 'linux'],
    ]) {
      const { run, calls } = scenario((w) => {
        w.processes = processes;
        w.ps = '';
      });
      await run(platform);
      assert.ok(!calls.some((call) => call.join(' ').includes('HasExited')));
    }
  });

  test('each form of a path under the factory root is read', () => {
    const read = (line) => {
      const mentions = factoryMentions(line, 'win32');
      return {
        folders: mentions.flatMap((m) => m.folders),
        unreadable: mentions.some((m) => m.unreadable),
      };
    };
    for (const path of [
      'C:\\x\\OtherTongue-wt\\ab1\\a.js',
      'C:/x/OtherTongue-wt/ab1/a.js',
      'C:\\\\x\\\\OtherTongue-wt\\\\ab1\\\\a.js',
      'C:\\/x\\/OtherTongue-wt\\/ab1\\/a.js',
      'c:\\x\\othertongue-wt\\AB1\\a.js',
      '/c/x/OtherTongue-wt//ab1',
      '"C:\\x\\OtherTongue-wt"\\ab1',
      'C:/x/OtherTongue-wt/"ab1"',
      'C:/x/OtherTongue-wt/./ab1',
    ]) {
      const line = `node "${path}" --key=${PRIVATE}`;
      assert.deepEqual(read(line), { folders: ['ab1'], unreadable: false }, path);
      assert.ok(!factoryMentions(line, 'win32')[0].path.includes(PRIVATE));
    }
    for (const end of [';', '&&', ',', ')', "'", '"', '|', '>', '.', '. Then', ':', '=1']) {
      const line = `cd /x/OtherTongue-wt/ab1${end}`;
      assert.deepEqual(read(line), { folders: ['ab1'], unreadable: false }, end);
    }
    for (const id of ['uei.5', 'stack-cdta.12']) {
      assert.deepEqual(read(`OtherTongue-wt/${id}.`).folders, [id]);
    }
    assert.deepEqual(factoryMentions('/x/othertongue-wt/ab1', 'linux'), []);

    // The root folder itself names no folder, and hides none.
    for (const line of [
      'code C:\\x\\OtherTongue-wt',
      'code C:\\x\\OtherTongue-wt\\',
      'code "C:\\x\\OtherTongue-wt\\" --wait',
      "grep 'OtherTongue-wt[\\/]'",
    ]) {
      assert.deepEqual(read(line), { folders: [], unreadable: false }, line);
    }
    for (const [path, folders] of [
      ['OtherTongue-wt/*', []],
      ['OtherTongue-wt/$ID/a', []],
      ['OtherTongue-wt/<id>', []],
      ['OtherTongue-wt/../x', ['x']],
      ['OtherTongue-wt/ab1/../../x', ['ab1', 'x']],
      ['OtherTongue-wt/ab*', ['ab']],
      ['OtherTongue-wt/ab1${N}', ['ab1']],
    ]) {
      assert.deepEqual(read(path), { folders, unreadable: true }, path);
    }
    // A variable, a pattern or a short name below the folder, at any depth.
    for (const below of [
      '$X/a.js',
      'src/%X%/a.js',
      'src/a/*.js',
      'a?/b',
      '[ab]/c',
      '{a,b}/c',
      'PROGRA~1/a.js',
      '`x`/a.js',
      'src/pre"$X"/a.js',
      '..$X/a.js',
    ]) {
      const path = `OtherTongue-wt/ab1/${below}`;
      assert.equal(read(path).unreadable, true, path);
      assert.equal(read(path).folders[0], 'ab1', path);
    }
    // A pattern in an argument after a space is not part of the name.
    assert.equal(read('OtherTongue-wt/ab1/a.js --grep x*').unreadable, false);
    for (const path of ['OtherTongue-wt/ab1/../cd2', 'OtherTongue-wt\\ab1\\my dir\\..\\..\\cd2']) {
      assert.deepEqual(read(path), { folders: ['ab1', 'cd2'], unreadable: false }, path);
    }
  });

  test('an npm shim path holds the worktree, and its process is read', async () => {
    const data = await scenario((w) => {
      const shim = `${w.tree}\\node_modules\\.bin\\\\..\\vite\\bin\\vite.js`;
      w.processes = [proc(10, `"node" "${shim}"`)];
    }).run();
    assert.equal(only(data.worktrees).reason, 'process 10 names the folder');
    assert.equal(only(data.images).status, 'fail');
    assert.equal(only(data.processes).status, 'pass', only(data.processes).reason);
    assert.equal(only(data.processes).bead, ID);
  });

  test('a path that cannot be read, alone, keeps every worktree', async () => {
    const data = await scenario((w) => {
      w.processes = [proc(10, `node ${w.root}/$ID/a.js`)];
    }).run();
    assert.equal(only(data.worktrees).reason, 'process 10 has a path that cannot be read');
    assert.equal(only(data.images).status, 'fail');
    assert.match(only(data.processes).reason, /cannot be read/);
  });

  test('a process that names only the root folder keeps no worktree', async () => {
    const data = await scenario((w) => {
      w.processes = [proc(10, `code "${w.root}/"`)];
    }).run();
    assert.equal(only(data.worktrees).status, 'pass', only(data.worktrees).reason);
    assert.match(only(data.processes).reason, /names no folder/);
  });

  for (const [why, change] of [
    ['has a detached HEAD', (w) => (w.worktrees[1].branch = null)],
    ['is not listed by git', (w) => w.worktrees.pop()],
    [
      'is gone',
      (w) => {
        rmSync(w.worktrees[1].path, { recursive: true });
        w.worktrees.pop();
      },
    ],
  ]) {
    test(`a process of a stack folder that ${why} does not pass`, async () => {
      const { world, run } = stack('');
      world.processes = [proc(10, `node ${join(world.root, 'stack-ab1', 'a.js')}`)];
      change(world);
      const data = await run();
      assert.equal(only(data.processes).status, 'fail');
      assert.equal(only(data.processes).reason, 'the branch of the stack worktree is unknown');
      const gone = why === 'is gone';
      assert.equal(only(data.images).status, gone ? 'pass' : 'fail', only(data.images).reason);
    });
  }

  test('every folder of a command line is held and must pass', async () => {
    for (const [second, reason] of [
      ['cd2', /cd2 is open/],
      ['nothing', /identifies no bead/],
      ['*', /cannot be read/],
    ]) {
      const data = await scenario((w) => {
        w.beads.push({ id: 'OtherTongue-cd2', status: 'open' });
        w.processes = [
          proc(10, `node ${join(w.root, 'ab1', 'a.js')} ${w.root}/${second}/b --k=${PRIVATE}`),
        ];
      }).run();
      assert.match(only(data.processes).reason, reason);
      assert.match(only(data.worktrees).reason, /process 10 names the folder/);
      assert.ok(!JSON.stringify(data).includes(PRIVATE));
    }
    const data = await scenario((w) => {
      w.beads.push({ id: 'OtherTongue-cd2', status: 'closed' });
      w.processes = [proc(10, `node ${w.root}/ab1/a ${w.root}/cd2/b`)];
    }).run();
    assert.equal(only(data.processes).status, 'pass', only(data.processes).reason);
  });

  test('a process needs judgment while a codex process with no bead runs', async () => {
    const data = await scenario((w) => {
      w.processes = [
        proc(10, `node ${join(w.root, 'ab1', 'a.js')}`),
        proc(11, 'node worker', { ParentProcessId: 10 }),
        proc(5, 'codex exec', { Name: 'codex.exe' }),
      ];
    }).run();
    assert.deepEqual(
      data.processes.map((p) => p.status),
      ['judgment', 'judgment'],
    );
  });

  test('a session id in the notes can be its first 8 characters', () =>
    keepsWorktree((w) => {
      w.beads[0].notes += '\ndispatched claude session feedbeef';
      w.agents = [{ id: 's1', sessionId: 'feedbeef-1111-2222', state: 'working', cwd: w.primary }];
    }, /live claude session s1/));

  test('on Linux, the ps output is read, with the days of the CPU time', async () => {
    const { world, run } = scenario();
    const path = join(world.root, 'ab1', 'a.js');
    world.ps =
      `     10     1 Thu Jan  1 00:00:00 2026 1-02:03:04 node ${path}\n` +
      `     11    10 Thu Jan  1 00:00:01 2026 00:00:05 node worker\n` +
      `     12     1 Thu Jan  1 00:00:01 2026 00:00:00 \n`;
    const data = await run('linux');
    assert.deepEqual(data.warnings, []);
    assert.deepEqual(
      data.processes.map((p) => [p.pid, p.status, p.cpuSeconds]),
      [
        [10, 'pass', 93_784],
        [11, 'pass', 5],
      ],
    );
  });

  test('a ps line that cannot be read makes the processes unknown', async () => {
    const { world, run } = scenario();
    world.ps = 'something else\n';
    const data = await run('linux');
    assert.equal(data.processes, null);
    assert.equal(only(data.worktrees).reason, 'processes unknown');
  });

  test('the own process and its parents are never listed', async () => {
    const data = await scenario((w) => {
      const line = `node ${join(w.root, 'ab1', 'a.js')}`;
      w.processes = [proc(500, line), proc(999, line, { ParentProcessId: 500 })];
    }).run();
    assert.deepEqual(data.processes, []);
    assert.equal(only(data.worktrees).status, 'pass');
  });
});

test('a bead id matches as a whole token', () => {
  const id = 'OtherTongue-6l7.1';
  for (const text of ['6l7.1 build', 'OtherTongue-6l7.1', 'bead/6l7.1-x', 'Fix (6l7.1).']) {
    assert.ok(namesBead(text, id), text);
  }
  for (const text of ['6l7.10', '6l7.1.2', 'a6l7.1', '16l7.1', null]) {
    assert.ok(!namesBead(text, id), String(text));
  }
});

test('the text fits in one tool result and keeps every item to act on', async () => {
  const data = await scenario().run();
  const many = (count, make) => Array.from({ length: count }, (_, i) => make(i));
  data.containers = [
    ...many(20, (i) => ({ name: `ot-ab1-${i}`, status: 'pass' })),
    ...many(3000, (i) => ({ name: `ot-kept-${i}`, status: 'fail', reason: `reason ${i}` })),
  ];
  const text = formatText(data);
  assert.ok(text.length <= TEXT_LIMIT, String(text.length));
  assert.match(text, /more lines are cut/);
  assert.match(text, /Codex processes:/);
  for (let i = 0; i < 20; i++) assert.ok(text.includes(`ot-ab1-${i}\n`), String(i));
});

describe('read-only', () => {
  test('write commands are rejected', () => {
    const git = ['--no-optional-locks', '-c', 'core.fsmonitor=false'];
    for (const [cmd, ...args] of [
      ['git', ...git, 'push', 'origin', ':x'],
      ['git', ...git, 'branch', '-D', 'x'],
      ['git', ...git, 'worktree', 'remove', 'x'],
      ['git', ...git, 'ls-remote', '--upload-pack=x', 'origin'],
      ['git', ...git, 'ls-remote', '--heads', 'origin', 'refs/heads/bead/*', '--upload-pack=x'],
      ['docker', 'image', 'rm', 'x'],
      ['docker', 'rm', '-f', 'ot-x'],
      ['docker', 'image', 'ls', 'ot-compose-caddy-test', '--format', '{{.Tag}}', 'x'],
      ['bd', 'close', 'x'],
      ['claude', 'stop', 'x'],
      ['powershell.exe', '-Command', 'Stop-Process -Id 1'],
      ['powershell.exe', ...WINDOWS_EXITED, '; Stop-Process -Id 1'],
      ['powershell.exe', ...WINDOWS_EXITED.slice(0, 3), 'Get-Process | Stop-Process'],
      ['rm', '-rf', 'x'],
    ]) {
      assert.throws(() => assertPlanCommand(cmd, args), /read-only/, [cmd, ...args].join(' '));
    }
  });

  test('the ended check is on the list, in full', () => {
    assert.doesNotThrow(() => assertPlanCommand('powershell.exe', WINDOWS_EXITED));
  });

  test('a run uses only listed commands, each one time', async () => {
    const { run, calls } = scenario();
    await run();
    assert.ok(calls.length > 10);
    const texts = calls.map((c) => JSON.stringify(c));
    assert.deepEqual(
      texts.filter((c, i) => texts.indexOf(c) !== i),
      [],
    );
    for (const [cmd, ...args] of calls) assertPlanCommand(cmd, args);
  });

  test('the script starts no process itself and changes no file', () => {
    const source = readFileSync(new URL('./cleanup-plan.mjs', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /child_process/);
    assert.doesNotMatch(source, /\b(writeFile|appendFile|rm|rmdir|unlink|mkdir|rename)(Sync)?\(/);
    assert.match(source, /check: assertPlanCommand/);
  });
});

test('arguments', () => {
  assert.equal(parseArgs(['--json']).json, true);
  assert.ok(parseArgs(['--since', '3d']).since instanceof Date);
  assert.throws(() => parseArgs(['--apply']), /unknown option/);
  assert.throws(() => parseArgs(['--since']), /needs a value/);
});
