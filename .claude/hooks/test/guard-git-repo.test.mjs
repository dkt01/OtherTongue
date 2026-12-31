// guard-git with real git repositories and worktrees. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { hooks, run, bash, pwsh, git, useRepos, tmp, onMain, onBead } from './fixtures.mjs';

useRepos();

// ---------- guard-git with real git repositories ----------

test('real git: blocks commit in a repo on main, allows on a bead branch', () => {
  assert.equal(run('guard-git.mjs', bash('git commit -m x', onMain), null), 2);
  assert.equal(run('guard-git.mjs', bash('git commit -m x', onBead), null), 0);
});

test('real git: follows git -C and cd to the repo the command acts on', () => {
  const fwd = (p) => p.replace(/\\/g, '/');
  assert.equal(run('guard-git.mjs', bash(`git -C "${fwd(onBead)}" commit -m x`, onMain), null), 0);
  assert.equal(run('guard-git.mjs', bash(`git -C "${fwd(onMain)}" commit -m x`, onBead), null), 2);
  assert.equal(
    run('guard-git.mjs', bash(`cd "${fwd(onMain)}" && git commit -m x`, onBead), null),
    2,
  );
  assert.equal(run('guard-git.mjs', bash(`cd "${fwd(onBead)}" && git push`, onMain), null), 0);
});

test('real git: Windows backslash paths in double quotes; unreadable dirs fall back', () => {
  assert.equal(run('guard-git.mjs', bash(`cd "${onMain}" && git commit -m x`, onBead), null), 2);
  assert.equal(run('guard-git.mjs', bash(`cd "${onMain}" && git push`, onBead), null), 2);
  assert.equal(
    run('guard-git.mjs', bash('cd ~/no-such-repo-xyz && git commit -m x', onMain), null),
    2,
  );
  assert.equal(run('guard-git.mjs', bash('cd $NO_SUCH_VAR && git push', onMain), null), 2);
});

test('real git: a new repository with no commit uses its own unborn branch (745x)', () => {
  const fwd = (p) => p.replace(/\\/g, '/');
  const unborn = (name) => {
    const dir = join(tmp, `unborn-${name.replace(/\//g, '-')}`);
    execFileSync('git', ['init', '-q', '-b', name, dir], { stdio: 'ignore' });
    return dir;
  };
  const scratch = unborn('scratch');
  const bead = unborn('bead/x');
  const main = unborn('main');
  // The session is on main, the repository of the command is not.
  assert.equal(run('guard-git.mjs', bash('git commit -m x', scratch), null), 0);
  assert.equal(run('guard-git.mjs', bash('git commit -m x', bead), null), 0);
  assert.equal(run('guard-git.mjs', bash(`git -C "${fwd(scratch)}" commit -m x`, onMain), null), 0);
  assert.equal(run('guard-git.mjs', bash(`cd "${fwd(bead)}" && git commit -m x`, onMain), null), 0);
  assert.equal(run('guard-git.mjs', bash(`cd "${fwd(scratch)}" && git push`, onMain), null), 0);
  // An unborn main is still protected.
  assert.equal(run('guard-git.mjs', bash('git commit -m x', main), null), 2);
  assert.equal(run('guard-git.mjs', bash(`git -C "${fwd(main)}" commit -m x`, onBead), null), 2);
});

test('round 3: checkout variants and redirects', () => {
  assert.equal(git('bead/x', 'git checkout main a.txt && git commit -m x'), 0);
  assert.equal(git('bead/x', 'git checkout -t origin/main && git commit -m x'), 2);
  assert.equal(git('bead/x', 'git push origin bead/x 2>&1 | tail -3'), 0);
  assert.equal(git('main', 'git push 2>&1'), 2);
});

test('override is ignored outside NODE_ENV=test', () => {
  const r = spawnSync(process.execPath, [join(hooks, 'guard-git.mjs')], {
    input: JSON.stringify(bash('git commit -m x', onMain)),
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production', OT_HOOK_BRANCH: 'bead/x' },
  });
  assert.equal(r.status, 2);
});

// ---------- guard-git: worktree removal ----------

/** A repository with a linked worktree `wt/<name>`, and a folder outside it. */
function worktreeFixture(name, { linked }) {
  const root = mkdtempSync(join(tmpdir(), 'ot-hook-wt-'));
  const repo = join(root, 'repo');
  const wt = join(root, 'wt', name);
  const outside = join(root, 'outside');
  mkdirSync(repo);
  mkdirSync(outside);
  writeFileSync(join(outside, 'keep.txt'), 'x');
  const g = (...a) => execFileSync('git', a, { cwd: repo, stdio: 'ignore' });
  g('init', '-b', 'main');
  g('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '--allow-empty', '-m', 'x');
  g('worktree', 'add', wt, '-b', name);
  mkdirSync(join(wt, 'node_modules', '@scope'), { recursive: true });
  const link = join(wt, 'node_modules', '@scope', 'pkg');
  if (linked) symlinkSync(outside, link, 'junction');
  return { root, repo, wt, link };
}

const guardOn = (platform, event) =>
  run('guard-git.mjs', event, null, [], { OT_HOOK_PLATFORM: platform });

test('blocks git worktree remove of a worktree with a link, on Windows only', () => {
  const { root, repo, wt, link } = worktreeFixture('abc', { linked: true });
  try {
    const path = wt.replaceAll('\\', '/');
    for (const event of [
      bash(`git worktree remove ${path}`, repo),
      bash(`git worktree remove --force "${path}"`, repo),
      bash(`git -C ${repo.replaceAll('\\', '/')} worktree remove ../wt/abc`, root),
      bash(`cd ${path} && git worktree remove .`, repo),
      // git accepts the last part of the path as the name of a worktree.
      bash('git worktree remove abc', repo),
      pwsh(`git worktree remove '${wt}'`, repo),
      bash('git worktree remove "$WT"', repo),
      bash('git worktree remove ../wt/*', repo),
    ]) {
      assert.equal(guardOn('win32', event), 2, event.tool_input.command);
    }
    assert.equal(guardOn('linux', bash(`git worktree remove ${path}`, repo)), 0);

    // After the link is removed, the removal is allowed.
    rmSync(link, { recursive: false, force: true });
    assert.equal(guardOn('win32', bash(`git worktree remove ${path}`, repo)), 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('on Windows, allows git worktree remove of a worktree with no link, and help', () => {
  const { root, repo, wt } = worktreeFixture('plain', { linked: false });
  try {
    for (const event of [
      bash('git worktree remove ../wt/plain', repo),
      bash(`git worktree remove "${wt}" 2>&1`, repo),
      // The file after a redirect is not a target.
      bash(`git worktree remove "${wt}" > log.txt`, repo),
      bash(`git worktree remove "${wt}" 2>> log.txt < in.txt`, repo),
      // An absolute path does not need the current folder.
      bash(`cd - && git worktree remove "${wt}"`, repo),
      bash('cd - && cd "' + repo + '" && git worktree remove ../wt/plain', repo),
      // A `cd` in a child shell does not carry over.
      bash('bash -c "cd -"; git worktree remove ../wt/plain', repo),
      bash('git worktree remove plain', repo),
      bash('git worktree remove -h', repo),
      bash('git worktree remove --help', repo),
      bash('git worktree list', repo),
    ]) {
      assert.equal(guardOn('win32', event), 0, event.tool_input.command);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('on Windows, blocks git worktree remove if it cannot know the folder', () => {
  // No link here: each command is blocked only because the folder is unknown.
  const { root, repo, wt } = worktreeFixture('plain', { linked: false });
  writeFileSync(join(repo, 'wt.txt'), wt);
  try {
    for (const event of [
      // xargs adds paths that the hook cannot see.
      bash('xargs git worktree remove < wt.txt', repo),
      bash(`cat wt.txt | xargs -n 1 git worktree remove --force "${wt}"`, repo),
      // A file is not a worktree folder, and the file after `<` is not a target.
      bash('git worktree remove wt.txt', repo),
      bash('git worktree remove < wt.txt', repo),
      // The hook does not know the folder after these.
      bash('cd - && git worktree remove ../wt/plain', repo),
      bash('cd && git worktree remove ../wt/plain', repo),
      bash('popd && git worktree remove ../wt/plain', repo),
      bash('cd - && cd . && git worktree remove ../wt/plain', repo),
      pwsh('Pop-Location; git worktree remove ../wt/plain', repo),
      // No path: the lexer splits at a parenthesis and a backtick.
      bash('git worktree remove', repo),
      bash('git worktree remove --force', repo),
      bash('git worktree remove $(cat path.txt)', repo),
      bash('git worktree remove `cat path.txt`', repo),
      bash('cat path.txt | xargs git worktree remove', repo),
      pwsh('git worktree remove (Join-Path $root plain)', repo),
      pwsh('git worktree remove $(Get-Content path.txt)', repo),
      // The shell expands `~`.
      bash('git worktree remove ~/wt/plain', repo),
      bash('cd ~ && git worktree remove ../wt/plain', repo),
      bash('git -C ~/repo worktree remove plain', repo),
      // The folder that git runs in does not exist.
      bash('cd "$DIR" && git worktree remove ../wt/plain', repo),
      bash('git -C no-such-dir worktree remove ../../wt/plain', repo),
      // No such folder or worktree name.
      bash('git worktree remove no-such-worktree', repo),
      bash('git worktree remove /no-such-root/wt/plain', repo),
      bash('git worktree remove ../wt/plai[n]', repo),
    ]) {
      assert.equal(guardOn('win32', event), 2, event.tool_input.command);
    }
    assert.equal(guardOn('linux', bash('git worktree remove no-such-worktree', repo)), 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test(
  'on Windows, blocks an MSYS path, which Node resolves to another folder',
  { skip: process.platform !== 'win32' },
  () => {
    const { root, repo, wt } = worktreeFixture('msys', { linked: false });
    try {
      // Without the drive, Node finds this folder, but Git Bash does not mean it.
      const path = wt.replaceAll('\\', '/').replace(/^[a-z]:/i, '');
      for (const command of [
        `git worktree remove "${path}"`,
        `cd "${path}" && git worktree remove .`,
        `git -C "${path}" worktree remove .`,
      ]) {
        assert.equal(guardOn('win32', bash(command, repo)), 2, command);
      }
      const drive = wt.replaceAll('\\', '/').replace(/^([a-z]):/i, '/$1');
      assert.equal(guardOn('win32', bash(`git worktree remove "${drive}"`, repo)), 0, drive);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);

// Windows ignores chmod, and root can read every folder.
const cannotLockFolder = process.platform === 'win32' || process.getuid?.() === 0;

test(
  'on Windows rules, blocks git worktree remove if a folder cannot be read',
  { skip: cannotLockFolder },
  () => {
    const { root, repo, wt } = worktreeFixture('locked', { linked: false });
    const locked = join(wt, 'node_modules');
    try {
      chmodSync(locked, 0o000);
      assert.equal(guardOn('win32', bash(`git worktree remove "${wt}"`, repo)), 2);
    } finally {
      chmodSync(locked, 0o755);
      rmSync(root, { recursive: true, force: true });
    }
  },
);
