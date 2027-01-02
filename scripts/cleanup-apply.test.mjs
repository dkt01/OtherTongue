// Tests of the two scripts that delete. Each test makes its own git repository and factory root
// in a temporary folder. The sources other than git are fakes.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';

import {
  apply,
  blockingWarning,
  exitCode,
  formatResults,
  listFiles,
  parseApplyArgs,
} from './cleanup-apply.mjs';
import { isCodexDaemon, run } from './factory-status.mjs';
import {
  assertApplyCommand,
  BUILD_FOLDERS,
  removeBuildFolder,
  WORKTREE_REMOVE,
  worktreeDoubt,
} from './remove-folder.mjs';

const temp = realpathSync.native(mkdtempSync(join(tmpdir(), 'ot-cleanup-apply-')));
after(() => rmSync(temp, { recursive: true, force: true }));

const ID = 'OtherTongue-ab1';
const BRANCH = 'bead/ab1-x';
let cases = 0;

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });

const put = (path, text = 'x') => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

/** A junction on Windows, a symbolic link on other systems. */
const link = (target, path) => {
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(target, path, 'junction');
};

/** A repository with the finished bead `ab1` and its worktree. */
function fixture() {
  const base = join(temp, `case-${++cases}`);
  const primary = join(base, 'OtherTongue');
  const root = join(base, 'OtherTongue-wt');
  const tree = join(root, 'ab1');
  const outside = join(base, 'outside');
  put(join(primary, '.gitignore'), 'node_modules\ntarget\ndist/\ndist-e2e/\nscratchpad/\n.env\n');
  put(join(primary, 'apps/web/main.js'));
  put(join(outside, 'precious.txt'), 'keep me');
  mkdirSync(root);
  git(primary, 'init', '-q', '-b', 'main');
  for (const [key, value] of [
    ['user.name', 'Test'],
    ['user.email', 'test@example.invalid'],
    ['commit.gpgsign', 'false'],
    ['core.autocrlf', 'false'],
  ]) {
    git(primary, 'config', key, value);
  }
  git(primary, 'add', '-A');
  git(primary, 'commit', '-q', '-m', 'start');
  git(primary, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(primary, 'worktree', 'add', '-q', '-b', BRANCH, tree);

  const world = {
    base,
    primary,
    root,
    tree,
    outside,
    beads: [{ id: ID, status: 'closed', notes: `Worktree (factory managed): ${tree}` }],
    agents: [],
    /** The output of `claude agents --json --all`, if it differs from `agents`. */
    allAgents: null,
    processes: [],
    failing: new Set(),
    env: {},
    calls: [],
    /** Changes the world when a command runs. */
    on: () => {},
  };
  const exec = async (cmd, args, options = {}) => {
    world.calls.push([cmd, ...args]);
    world.on(cmd, args);
    assertApplyCommand(cmd, args, root);
    if (world.failing.has(cmd)) return { ok: false, reason: 'command not found', stdout: '' };
    if (cmd === 'git' && !args.includes('ls-remote')) {
      return run(cmd, args, { cwd: options.cwd, check: () => {} });
    }
    const processes =
      process.platform === 'win32'
        ? JSON.stringify(
            args[3]?.includes('codex')
              ? world.processes.filter((p) => p.Name.startsWith('codex'))
              : world.processes,
          )
        : world.processes
            .map((p) =>
              args.includes('pid=,args=')
                ? `${p.ProcessId} ${p.CommandLine}`
                : `${p.ProcessId} 1 Thu Jan 1 00:00:00 2026 00:00:01 ${p.CommandLine}`,
            )
            .join('\n');
    const outputs = {
      git: '',
      gh: '[]',
      bd: JSON.stringify(world.beads),
      claude: JSON.stringify((args.includes('--all') && world.allAgents) || world.agents),
      codex: 'codex 1',
      docker: '',
      'powershell.exe': processes,
      ps: processes,
    };
    return { ok: true, stdout: outputs[cmd] };
  };
  const logged = [];
  const start = (options) =>
    apply({
      exec,
      repoDir: primary,
      env: world.env,
      pid: 999,
      cwd: primary,
      log: (entry) => logged.push(entry),
      ...options,
    });
  return { world, exec, start, logged };
}

const proc = (ProcessId, CommandLine, Name = 'node.exe') => ({
  Name,
  ProcessId,
  ParentProcessId: 1,
  CommandLine,
});

const only = (list) => {
  assert.equal(list.length, 1);
  return list[0];
};

const removals = (world) => world.calls.filter((call) => call.includes('remove'));

/** Asserts that apply keeps the worktree for this reason and starts no removal. */
async function keeps(change, reason, options) {
  const { world, start } = fixture();
  change(world);
  const item = only((await start(options)).results);
  assert.equal(item.status, 'kept', JSON.stringify(item));
  assert.match(item.reason, reason);
  assert.ok(existsSync(world.tree), 'the worktree stays');
  assert.deepEqual(removals(world), []);
  return world;
}

describe('apply removes a finished worktree', { concurrency: 4 }, () => {
  test('and not the targets of its links, its branch, or a container or image', async () => {
    const { world, start, logged } = fixture();
    link(world.outside, join(world.tree, 'node_modules', '@othertongue', 'pack'));
    link(world.outside, join(world.tree, 'target'));
    put(join(world.tree, 'node_modules', 'a', 'index.js'));
    const data = await start();
    assert.equal(only(data.results).status, 'removed', only(data.results).reason);
    assert.ok(!existsSync(world.tree));
    assert.equal(readFileSync(join(world.outside, 'precious.txt'), 'utf8'), 'keep me');
    assert.match(git(world.primary, 'branch', '--list', BRANCH), /ab1-x/);
    assert.deepEqual(
      world.calls.filter(([cmd, verb]) => cmd === 'docker' && !['ps', 'image'].includes(verb)),
      [],
    );
    assert.equal(removals(world).length, 1);
    assert.ok(!removals(world)[0].includes('--force'));
    assert.deepEqual(
      logged.filter((e) => e.path === world.tree).map((e) => e.result),
      ['deleting', 'removed'],
    );
    assert.equal(exitCode(data), 0);
  });

  test('after it archives scratchpad/, and a second run changes nothing', async () => {
    const { world, start } = fixture();
    put(join(world.tree, 'scratchpad', 'ab1', 'shot.txt'), 'evidence');
    mkdirSync(join(world.tree, 'scratchpad', 'empty'));
    const item = only((await start()).results);
    assert.equal(item.status, 'removed', item.reason);
    assert.ok(item.archive.startsWith(join(world.root, '_scratchpad-archive', 'ab1')));
    assert.equal(readFileSync(join(item.archive, 'ab1', 'shot.txt'), 'utf8'), 'evidence');
    assert.deepEqual([...listFiles(item.archive).keys()].sort(), [
      'ab1/',
      'ab1/shot.txt',
      'empty/',
    ]);

    const list = () => readdirSync(world.root, { recursive: true }).sort();
    const before = list();
    world.calls.length = 0;
    assert.deepEqual((await start()).results, []);
    assert.deepEqual(removals(world), []);
    assert.deepEqual(list(), before);
  });

  test('if only an app-server daemon runs, or a done session has no process', async () => {
    const { world, start } = fixture();
    world.processes = [
      proc(5, 'codex app-server', 'codex.exe'),
      proc(6, 'codex.exe app-server daemon pid-update-loop', 'codex.exe'),
      // A rogue process of another closed bead.
      proc(7, `node ${join(world.root, 'cd2', 'a.js')}`),
    ];
    world.beads.push({ id: 'OtherTongue-cd2', status: 'closed' });
    world.agents = [{ id: 's1', name: 'ab1', state: 'done', cwd: world.primary }];
    assert.equal(only((await start()).results).status, 'removed');
  });

  test('if the --all list has an ended session with no pid that a note names', async () => {
    const { world, start } = fixture();
    world.beads[0].notes += '\ndispatched claude session s7';
    world.allAgents = [{ id: 's7', state: 'stopped', cwd: world.tree }];
    const item = only((await start()).results);
    assert.equal(item.status, 'removed', item.reason);
  });

  test('entry whose folder is missing, with no prune of other entries', async () => {
    const { world, start } = fixture();
    const other = join(world.base, 'other');
    git(world.primary, 'worktree', 'add', '-q', '-b', 'spare', other);
    rmSync(other, { recursive: true });
    rmSync(world.tree, { recursive: true });
    assert.equal(only((await start()).results).status, 'removed');
    const listed = git(world.primary, 'worktree', 'list', '--porcelain');
    assert.ok(!listed.includes(BRANCH));
    assert.ok(listed.includes('refs/heads/spare'));
  });

  test('only of the bead that --bead names', async () => {
    const { world, start } = fixture();
    assert.deepEqual((await start({ beads: ['zz9'] })).results, []);
    assert.ok(existsSync(world.tree));
    assert.equal(only((await start({ beads: [ID] })).results).status, 'removed');
  });

  test('of each worktree of the bead of --bead, and reports an id with none', async () => {
    const { world, start } = fixture();
    const second = join(world.root, 'ab1-second');
    git(world.primary, 'worktree', 'add', '-q', '-b', 'bead/ab1-second', second);
    world.beads[0].notes += `\nWorktree (factory managed): ${second}`;
    const data = await start({ beads: ['ab1', 'zz9'] });
    assert.equal(data.results.length, 2, JSON.stringify(data.results));
    assert.deepEqual(data.unmatched, ['zz9']);
    assert.equal(exitCode({ beads: ['zz9'], results: [] }), 0);
  });

  test('and does not say that an id has no worktree if bd gave a warning', async () => {
    const { world, start } = fixture();
    world.failing.add('bd');
    const data = await start({ beads: ['ab1.2'] });
    assert.deepEqual(data.unmatched, []);
    assert.deepEqual(data.unknown, ['ab1.2']);
    assert.equal(exitCode(data), 3);
    assert.match(formatResults(data), /Worktrees not known \(bd warning\): ab1\.2/);
    assert.doesNotMatch(formatResults(data), /No worktree of/);
    assert.ok(existsSync(world.tree));
  });

  test('of a stack, for the id of a layer', async () => {
    const { world, start } = fixture();
    const stack = join(world.root, 'stack-ab1');
    git(world.primary, 'worktree', 'move', world.tree, stack);
    world.beads[0].notes = `stack bottom; stack ab1. Worktree: ${stack}`;
    world.beads.push({ id: `${ID}.2`, status: 'closed', notes: 'stacked on ab1; stack ab1' });
    const data = await start({ beads: ['ab1.2'] });
    assert.equal(only(data.results).status, 'removed', only(data.results).reason);
    assert.deepEqual(data.unmatched, []);
  });

  test('and reads nothing of Docker, CI runs or the remote', async () => {
    const { world, start } = fixture();
    await start();
    assert.deepEqual(
      world.calls.filter(
        ([cmd, ...args]) => cmd === 'docker' || args.includes('ls-remote') || args[0] === 'run',
      ),
      [],
    );
  });

  test('and keeps the status and the archive if the log then fails', async () => {
    const { world, start } = fixture();
    put(join(world.tree, 'scratchpad', 'a.txt'));
    const data = await start({
      log: (entry) => {
        if (entry.result === 'removed') throw new Error('disk full');
      },
    });
    const item = only(data.results);
    assert.equal(item.status, 'removed');
    assert.match(item.reason, /log was not written: disk full/);
    assert.ok(existsSync(join(item.archive, 'a.txt')));
  });
});

describe('apply keeps a worktree', { concurrency: 4 }, () => {
  test('with a changed file', () =>
    keeps((w) => put(join(w.tree, 'apps/web/main.js'), 'new'), /1 changed files/));

  test('with an untracked file, also if a setting hides it', () =>
    keeps((w) => {
      git(w.primary, 'config', 'status.showUntrackedFiles', 'no');
      put(join(w.tree, 'notes.txt'));
    }, /1 untracked files/));

  test('with a change that the index hides', () =>
    keeps((w) => {
      git(w.tree, 'update-index', '--assume-unchanged', 'apps/web/main.js');
      put(join(w.tree, 'apps/web/main.js'), 'new');
    }, /index hides changes/));

  test('with a commit that is not pushed or merged', () =>
    keeps((w) => {
      put(join(w.tree, 'new.js'));
      git(w.tree, 'add', 'new.js');
      git(w.tree, 'commit', '-q', '-m', 'work');
    }, /no merge proof/));

  test('with an unknown ignored file', () =>
    keeps((w) => put(join(w.tree, '.env')), /ignored files: \.env/));

  for (const state of ['working', 'done']) {
    test(`with a session that has a pid, in state ${state}`, () =>
      keeps(
        (w) => (w.agents = [{ id: 's1', pid: 42, state, name: 'x', cwd: w.tree }]),
        /live claude session s1/,
      ));
  }

  test('with the own session in it', () =>
    keeps((w) => {
      w.env = { CLAUDE_CODE_SESSION_ID: 'me' };
      w.agents = [{ id: 's1', sessionId: 'me', pid: 42, cwd: w.tree }];
    }, /your own session/));

  test('in which the script runs', async () => {
    const { world, start } = fixture();
    const item = only((await start({ cwd: join(world.tree, 'apps') })).results);
    assert.match(item.reason, /this script runs in the folder/);
  });

  test('that a process names', () =>
    keeps(
      (w) => (w.processes = [proc(5, `node ${join(w.tree, 'server.js')}`)]),
      /process 5 names the folder/,
    ));

  test('while a Codex process with no bead runs', () =>
    keeps((w) => (w.processes = [proc(5, 'codex exec', 'codex.exe')]), /no bead id/));

  test('that a bead note gives to a Codex session', () =>
    keeps((w) => (w.beads[0].notes += '\ndispatched codex session 1a2b'), /Codex session/));

  test('of an open bead', () => keeps((w) => (w.beads[0].status = 'open'), /bead ab1 is open/));

  test('that is locked', () => keeps((w) => git(w.primary, 'worktree', 'lock', w.tree), /locked/));

  test('that holds another worktree', async () => {
    const { world, start } = fixture();
    const inner = join(world.tree, 'scratchpad', 'in');
    git(world.primary, 'worktree', 'add', '-q', '-b', 'inner', inner);
    const { results } = await start();
    assert.match(results.find((r) => r.path === world.tree).reason, /another worktree is inside/);
    assert.ok(existsSync(inner));
    assert.deepEqual(removals(world), []);
  });

  test('with a link in scratchpad/, and keeps its target', async () => {
    const { world, start } = fixture();
    link(world.outside, join(world.tree, 'scratchpad', 'out'));
    const item = only((await start()).results);
    assert.equal(item.status, 'kept');
    assert.match(item.reason, /link or a special file/);
    assert.ok(existsSync(world.tree));
    assert.ok(existsSync(join(world.outside, 'precious.txt')));
    assert.deepEqual(removals(world), []);
  });

  test('if a source gives a warning', () =>
    keeps((w) => w.failing.add('claude'), /a source gave a warning \(claude: /));

  test('if a proof changes between the two plans', () =>
    keeps((w) => {
      let plans = 0;
      w.on = (cmd) => {
        if (cmd === 'bd' && ++plans === 2) w.beads[0].status = 'open';
      };
    }, /bead ab1 is open/));

  test('if a session starts after the first plan', () =>
    keeps((w) => {
      let plans = 0;
      w.on = (cmd) => {
        if (cmd === 'bd' && ++plans === 2) w.agents = [{ id: 's9', pid: 1, cwd: w.tree }];
      };
    }, /live claude session s9/));

  // The log line "deleting" is after both plans and before the last reads.
  for (const [what, change, reason] of [
    ['an ignored file appears', (w) => put(join(w.tree, '.env')), /ignored files: \.env/],
    ['a file changes', (w) => put(join(w.tree, 'apps/web/main.js'), 'new'), /a file changed/],
    [
      'scratchpad/ gets a file',
      (w) => put(join(w.tree, 'scratchpad', 'late.txt')),
      /scratchpad\/ changed/,
    ],
    [
      'a session starts',
      (w) => (w.agents = [{ id: 's9', pid: 1, state: 'done', cwd: w.tree }]),
      /live claude session s9/,
    ],
    [
      'a session with a process appears only in the --all list',
      (w) => (w.allAgents = [{ id: 's9', pid: 1, state: 'stopped', cwd: w.tree }]),
      /live claude session s9/,
    ],
  ]) {
    test(`if ${what} directly before the removal`, async () => {
      const { world, start } = fixture();
      link(world.outside, join(world.tree, 'node_modules', 'pack'));
      const item = only(
        (
          await start({
            log: (entry) => {
              if (entry.result === 'deleting') change(world);
            },
          })
        ).results,
      );
      assert.equal(item.status, 'kept', JSON.stringify(item));
      assert.match(item.reason, reason);
      if (process.platform === 'win32') assert.match(item.reason, /links are removed already/);
      assert.ok(existsSync(world.tree));
      assert.ok(existsSync(join(world.outside, 'precious.txt')));
      assert.deepEqual(removals(world), []);
    });
  }

  test('with an untracked file under the name of a build folder', () =>
    keeps((w) => put(join(w.tree, 'apps/web/test-results/a.txt')), /1 untracked files/));

  test('whose missing folder comes back after the plan', async () => {
    const { world, start } = fixture();
    const saved = join(world.base, 'saved');
    renameSync(world.tree, saved);
    let lists = 0;
    world.on = (cmd, args) => {
      if (args.includes('list') && args.includes('worktree') && ++lists === 2) {
        renameSync(saved, world.tree);
      }
    };
    const item = only((await start()).results);
    assert.equal(item.status, 'kept', JSON.stringify(item));
    assert.match(item.reason, /missing folder came back/);
    assert.deepEqual(removals(world), []);
  });

  test('for another reason before a Codex reason', () =>
    keeps((w) => {
      w.beads[0].notes += '\ndispatched codex session 1a2b';
      git(w.tree, 'update-index', '--assume-unchanged', 'apps/web/main.js');
    }, /index hides changes/));

  test('and does not start in a git hook', async () => {
    const { world, start } = fixture();
    world.env = { GIT_DIR: join(world.primary, '.git') };
    await assert.rejects(start(), /GIT_DIR is set/);
    assert.deepEqual(world.calls, []);
  });

  test('if scratchpad/ changes after the archive', async () => {
    const { world, start } = fixture();
    put(join(world.tree, 'scratchpad', 'a.txt'));
    let plans = 0;
    world.on = (cmd) => {
      if (cmd === 'bd' && ++plans === 2) put(join(world.tree, 'scratchpad', 'b.txt'));
    };
    const item = only((await start()).results);
    assert.match(item.reason, /changed after the archive/);
    assert.ok(existsSync(join(world.tree, 'scratchpad', 'b.txt')));
  });

  test('if the log cannot be written', async () => {
    const { world, start } = fixture();
    const item = only(
      (
        await start({
          log: () => {
            throw new Error('disk full');
          },
        })
      ).results,
    );
    assert.equal(item.status, 'failed');
    assert.ok(existsSync(world.tree));
    assert.deepEqual(removals(world), []);
  });

  test('and reports it when git refuses the removal', async () => {
    const { world, exec, start } = fixture();
    const refuse = async (cmd, args, options) =>
      args.includes('remove')
        ? { ok: false, reason: 'command failed (exit 128)', stdout: '' }
        : exec(cmd, args, options);
    const data = await start({ exec: refuse });
    assert.match(only(data.results).reason, /git did not remove it.*process can hold/);
    assert.equal(exitCode(data), 1);
    assert.ok(existsSync(world.tree));
  });

  test(
    'and reports it when a process holds the folder, and does not stop the process',
    { skip: process.platform !== 'win32' && 'only Windows refuses to remove such a folder' },
    async () => {
      const { world, start } = fixture();
      // Its command line names no folder, so the plan cannot see it.
      const holder = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
        cwd: world.tree,
        stdio: 'ignore',
      });
      try {
        await new Promise((done) => holder.once('spawn', done));
        const item = only((await start()).results);
        assert.equal(item.status, 'failed', JSON.stringify(item));
        assert.match(item.reason, /a process can hold the folder/);
        assert.ok(existsSync(world.tree));
        assert.equal(holder.exitCode, null);
      } finally {
        const ended = new Promise((done) => holder.once('exit', done));
        holder.kill();
        await ended;
      }
    },
  );

  test('outside the factory root', async () => {
    const { world } = fixture();
    const listed = [{ path: world.primary }, { path: world.outside }];
    assert.match(worktreeDoubt(world.outside, world.root, listed), /not a direct child/);
    assert.match(worktreeDoubt(world.tree, world.root, listed), /does not list it/);
    assert.match(worktreeDoubt(world.tree, world.primary, listed), /factory root is not known/);
  });

  test('that was replaced by a link', async () => {
    const { world } = fixture();
    const listed = [{ path: world.primary }, { path: world.tree, branch: BRANCH }];
    assert.equal(worktreeDoubt(world.tree, world.root, listed), null);
    rmSync(world.tree, { recursive: true });
    link(world.outside, world.tree);
    assert.match(worktreeDoubt(world.tree, world.root, listed), /a link or not a folder/);
  });
});

// Both runs in a test use this test process, so each lock they write names this process.
describe('two cleanups at one time', { concurrency: 4 }, () => {
  const lockFile = (world) => join(world.root, '_queue', 'remove-ab1.lock');
  const held = (world, startTime = 'then') =>
    put(lockFile(world), JSON.stringify({ pid: 4242, startTime }));
  const processStart = (pid) => (pid === process.pid ? 'self' : 'then');

  test('remove a worktree one time, and neither reports a failure', async () => {
    const { world, start } = fixture();
    const options = { processStart };
    const both = await Promise.all([start(options), start(options)]);
    for (const data of both) {
      assert.equal(exitCode(data), 0, JSON.stringify(data.results));
      for (const item of data.results) assert.equal(item.status, 'removed', item.reason);
    }
    assert.equal(removals(world).length, 1);
    assert.ok(!existsSync(world.tree));
    assert.ok(!existsSync(lockFile(world)), 'the lock is free');
  });

  test('report a worktree that the other one removed while this one waited', async () => {
    const { world, start } = fixture();
    held(world);
    // The other cleanup: it removes the worktree and frees its lock. The question about its
    // process comes only while this one waits, so the test sets no timer. The run waits one retry.
    let removed = false;
    const ask = (pid) => {
      if (pid !== process.pid && !removed) {
        removed = true;
        git(world.primary, 'worktree', 'remove', world.tree);
        rmSync(lockFile(world));
      }
      return processStart(pid);
    };
    const data = await start({ processStart: ask });
    const item = only(data.results);
    assert.equal(item.status, 'removed', item.reason);
    assert.equal(item.reason, 'another cleanup removed it');
    assert.equal(exitCode(data), 0);
    assert.deepEqual(removals(world), []);
  });

  test('keep a worktree while the other one holds it too long', async () => {
    const { world, start } = fixture();
    held(world);
    const item = only((await start({ processStart, lockWaitMs: 0 })).results);
    assert.equal(item.status, 'kept', JSON.stringify(item));
    assert.equal(
      item.reason,
      `another cleanup still works on it (${lockFile(world)}). ` +
        'If no cleanup-apply.mjs process runs, delete that file.',
    );
    assert.ok(existsSync(world.tree));
    assert.ok(existsSync(lockFile(world)), 'the lock of the other one stays');
  });

  test('keep the worktree and name the error when the start time is unknown', async () => {
    const { world, start } = fixture();
    const unknown = () => undefined;
    const item = only((await start({ processStart: unknown, lockWaitMs: 0 })).results);
    assert.equal(item.status, 'kept', JSON.stringify(item));
    const error = 'cannot read the start time of this process';
    assert.equal(item.reason, `cleanup cannot lock this worktree (${error})`);
    assert.ok(existsSync(world.tree));
  });

  test('replace the lock of a process that is gone', async () => {
    const { world, start } = fixture();
    held(world);
    const gone = (pid) => (pid === process.pid ? 'self' : null);
    const item = only((await start({ processStart: gone })).results);
    assert.equal(item.status, 'removed', item.reason);
    assert.ok(!existsSync(lockFile(world)));
  });

  test('report the removal if the lock cannot be freed', async () => {
    const { world, start, logged } = fixture();
    // A folder in the place of the lock: the removal of a file fails on it.
    world.on = (cmd, args) => {
      if (cmd !== 'git' || !args.includes('remove')) return;
      rmSync(lockFile(world));
      mkdirSync(lockFile(world));
    };
    const item = only((await start({ processStart })).results);
    assert.equal(item.status, 'removed', item.reason);
    assert.ok(existsSync(lockFile(world)), 'the lock file stays after the failed release');
    assert.ok(logged.some((entry) => entry.action === 'free worktree lock'));
  });
});

describe('remove a build folder', { concurrency: 4 }, () => {
  const idle = () => null;
  const remove = ({ world, exec }, folder, options) =>
    removeBuildFolder({
      worktree: world.tree,
      folder,
      inUse: idle,
      exec,
      log: () => {},
      repoDir: world.primary,
      ...options,
    });

  test('removes each listed folder, and no target of a link', async () => {
    const f = fixture();
    const { world } = f;
    for (const folder of BUILD_FOLDERS) put(join(world.tree, folder, 'deep', 'a.js'));
    link(world.outside, join(world.tree, 'node_modules', 'pack'));
    for (const folder of BUILD_FOLDERS) {
      const result = await remove(f, folder);
      assert.equal(result.status, 'removed', `${folder}: ${result.reason}`);
      assert.ok(!existsSync(join(world.tree, folder)), folder);
    }
    assert.ok(existsSync(join(world.outside, 'precious.txt')));
    assert.ok(existsSync(join(world.tree, 'apps/web/main.js')));
    assert.equal((await remove(f, 'target')).status, 'absent');
  });

  test('removes only the link if the folder is a link', async () => {
    const f = fixture();
    link(f.world.outside, join(f.world.tree, 'node_modules'));
    const result = await remove(f, 'node_modules');
    assert.equal(result.status, 'removed', result.reason);
    assert.ok(!existsSync(join(f.world.tree, 'node_modules')));
    assert.ok(existsSync(join(f.world.outside, 'precious.txt')));
  });

  test('refuses each path that is not in the list', async () => {
    const f = fixture();
    const paths = ['scratchpad/node_modules', 'scratchpad/dist', 'apps', '..', '.', ''];
    paths.push('node_modules/', 'apps/web/../../node_modules', join(f.world.tree, 'node_modules'));
    for (const path of ['scratchpad/node_modules', 'scratchpad/dist']) {
      put(join(f.world.tree, path, 'a'));
    }
    for (const path of paths) {
      assert.equal((await remove(f, path)).reason, 'not in the list of build folders', path);
    }
    assert.ok(existsSync(join(f.world.tree, 'scratchpad/node_modules/a')));
    assert.ok(existsSync(join(f.world.tree, 'scratchpad/dist/a')));
  });

  test('keeps a listed folder for each failed proof', async () => {
    const f = fixture();
    const { world } = f;
    const dist = join(world.tree, 'apps/web/dist/a.js');
    put(dist);
    const reason = async (folder, options) => (await remove(f, folder, options)).reason;

    assert.match(await reason('apps/web/dist', { inUse: () => 'a session' }), /a session/);
    assert.match(await reason('apps/web/dist', { worktree: world.outside }), /not a direct child/);
    git(world.tree, 'add', '-f', 'apps/web/dist/a.js');
    assert.match(await reason('apps/web/dist'), /does not ignore|tracks files/);
    git(world.tree, 'rm', '-q', '--cached', 'apps/web/dist/a.js');
    writeFileSync(join(world.tree, '.gitignore'), '');
    assert.match(await reason('apps/web/dist'), /git does not ignore it/);
    world.beads[0].notes = '';
    assert.match(await reason('apps/web/dist'), /no bead note records it/);
    assert.ok(existsSync(dist));
  });

  test('writes no log line for a path that it keeps', async () => {
    const f = fixture();
    put(join(f.world.tree, 'target'));
    const logged = [];
    const result = await remove(f, 'target', { log: (entry) => logged.push(entry) });
    assert.match(result.reason, /not a folder/);
    assert.deepEqual(logged, []);
  });

  test('reports a removal as done if the log then fails', async () => {
    const f = fixture();
    put(join(f.world.tree, 'target', 'a'));
    const result = await remove(f, 'target', {
      log: (entry) => {
        if (entry.result === 'removed') throw new Error('disk full');
      },
    });
    assert.equal(result.status, 'removed');
    assert.match(result.reason, /log was not written: disk full/);
  });

  test('keeps a folder below a link', async () => {
    const f = fixture();
    put(join(f.world.outside, 'dist', 'a.js'));
    link(f.world.outside, join(f.world.tree, 'apps', 'site'));
    assert.match((await remove(f, 'apps/site/dist')).reason, /a folder above it is a link/);
    assert.ok(existsSync(join(f.world.outside, 'dist', 'a.js')));
  });

  test('needs a check of the users', async () => {
    const f = fixture();
    await assert.rejects(remove(f, 'target', { inUse: undefined }), /needs inUse/);
  });
});

describe('limits of the scripts', () => {
  const root = join(temp, 'OtherTongue-wt');

  test('the only command that removes is git worktree remove of a direct child', () => {
    assertApplyCommand('git', [...WORKTREE_REMOVE, join(root, 'ab1')], root);
    for (const [cmd, args, factoryRoot = root] of [
      ['git', [...WORKTREE_REMOVE, join(root, 'ab1', 'deep')]],
      ['git', [...WORKTREE_REMOVE, temp]],
      ['git', [...WORKTREE_REMOVE, join(root, 'ab1')], null],
      ['git', [...WORKTREE_REMOVE, '--force', join(root, 'ab1')]],
      ['git', ['worktree', 'remove', '--force', join(root, 'ab1')]],
      ['git', ['worktree', 'prune']],
      ['git', ['branch', '-D', BRANCH]],
      ['git', ['push', 'origin', `:${BRANCH}`]],
      ['docker', ['rm', '-f', 'ot-ab1-db']],
      ['docker', ['image', 'rm', 'ot-compose-caddy-test:ab1']],
      ['claude', ['stop', 's1']],
    ]) {
      assert.throws(() => assertApplyCommand(cmd, args, factoryRoot), /read-only/, args.join(' '));
    }
  });

  test('a warning blocks, unless it cannot concern the worktree', () => {
    const none = [
      'docker: command not found',
      'docker images: command not found',
      'codex: command not found',
      'ended processes: command not found',
      'gh merged PRs: only the newest 1000 were read',
      'git status in cd2: command failed (exit 1)',
    ];
    assert.equal(blockingWarning(none, 'ab1'), undefined);
    for (const warning of [
      'bd: command not found',
      'processes: could not read the output',
      'codex processes: command not found',
      'git status in ab1: command failed (exit 1)',
      'a new source: failed',
    ]) {
      assert.equal(blockingWarning([...none, warning], 'ab1'), warning);
    }
  });

  test('a wrong --bead value is not "all worktrees"', () => {
    assert.deepEqual(parseApplyArgs(['--bead', 'ab1', '--bead=cd2.1']).beads, ['ab1', 'cd2.1']);
    for (const argv of [['--bead'], ['--bead='], ['--bead', '--json'], ['--force']]) {
      assert.throws(() => parseApplyArgs(argv), argv.join(' '));
    }
  });

  test('an app-server daemon is not a session', () => {
    const is = (commandLine, name = 'codex.exe') => isCodexDaemon({ name, commandLine });
    // The forms of scripts/queue-runner.test.mjs: the runner and the cleanup must agree.
    for (const line of [
      'codex app-server',
      'codex app-server-broker',
      '"C:\\a b\\codex.exe" -c k=v app-server',
      'C:\\a b\\codex.exe app-server --x',
      'codex.exe -c "a=\\"x\\"" app-server',
      `codex${' --a'.repeat(40)}${' -c'.repeat(40)} app-server`,
      '/usr/bin/node /usr/lib/codex.js app-server',
    ]) {
      assert.equal(is(line), true, line);
    }
    assert.equal(is('/opt/codex-app-server', 'codex-app-server'), true);
    assert.equal(is('', 'codex-app-server-x86_64-pc-windows-msvc.exe'), true);
    for (const line of [
      'codex',
      'codex exec "fix the app-server start"',
      `codex${' --a'.repeat(40)} exec`,
      'codex resume',
      'node a.js',
      '',
    ]) {
      assert.equal(is(line), false, line);
    }
  });
});
