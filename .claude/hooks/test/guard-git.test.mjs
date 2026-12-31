// guard-git command rules, with the branch override. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, pwsh, git } from './fixtures.mjs';

// ---------- guard-git with the branch override ----------

test('blocks commit on main', () => {
  assert.equal(git('main', 'git add . && git commit -m "x"'), 2);
  assert.equal(git('main', 'git -c user.name=a commit -m x'), 2);
});

test('allows commit on a bead branch', () => {
  assert.equal(git('bead/x', 'git commit -m "feat: x"'), 0);
});

test('blocks push to main', () => {
  for (const c of [
    'git push origin main',
    'git push origin HEAD:main',
    'git push --force origin +main',
    'git push origin :main',
    'git push origin feature:refs/heads/main',
  ]) {
    assert.equal(git('bead/x', c), 2, c);
  }
  assert.equal(git('main', 'git push'), 2);
  assert.equal(git('main', 'git push origin HEAD'), 2);
});

test('blocks push --all and --mirror', () => {
  assert.equal(git('bead/x', 'git push --all origin'), 2);
  assert.equal(git('bead/x', 'git push --mirror origin'), 2);
});

test('allows push of a bead branch', () => {
  assert.equal(git('bead/x', 'git push -u origin bead/iq3.5-hooks'), 0);
  assert.equal(git('bead/x', 'git push'), 0);
  assert.equal(git('main', 'git push origin bead/x'), 0);
});

test('blocks hook skipping and merging', () => {
  for (const c of [
    'git commit --no-verify -m x',
    'git commit -nm x',
    'git push --no-verify',
    'git -c core.hooksPath=/dev/null commit -m x',
    'git config core.hooksPath /tmp/none',
    'gh pr merge 3 --squash',
    'gh stack merge',
    'gh -R o/r stack merge 2 --yes --squash',
    'gh extension exec stack merge',
    'gh ext exec stack merge 2',
    'gh extensions exec stack merge',
    'gh stack alias sm',
    'gh-stack merge',
    '/usr/bin/gh-stack merge 2',
    'gh-stack.exe merge',
    'gs merge',
    'gh-stack alias sm',
    'gs alias sm',
    '/usr/bin/gh pr merge 3',
    '"C:/Program Files/GitHub CLI/gh.exe" pr merge 3',
    'gh alias set sm "stack merge"',
    'gh api -X PUT repos/o/r/pulls/2/merge',
  ]) {
    assert.equal(git('bead/x', c), 2, c);
  }
});

test('allows a read-only query of core.hooksPath', () => {
  for (const c of [
    'git config core.hooksPath',
    'git config --get core.hooksPath',
    'git config --get-all core.hooksPath',
    'git config --local core.hooksPath',
    'git config --global --get core.hooksPath',
    'git config --local --get-all core.hooksPath',
    'git config --show-origin --get core.hooksPath',
    'git config get core.hooksPath',
    'git config get --all --local core.hooksPath',
    'git config --list --show-origin core.hooksPath',
    'git config --comment x --get core.hooksPath',
    'git config --get-all core.hooksPath ^regex',
    'git config --type=bool core.hooksPath',
    'git -C /tmp/x config --get core.hooksPath',
    'git -C /tmp/x config core.hooksPath',
    'git config --file .git/config --get core.hooksPath',
    'git config --get core.hooksPath 2>/dev/null',
    'git config --get core.hooksPath >out',
    'echo $(git config --get core.hooksPath)',
  ]) {
    assert.equal(git('bead/x', c), 0, c);
  }
});

test('blocks each change of core.hooksPath', () => {
  for (const c of [
    'git config core.hooksPath /tmp/none',
    'git config core.hooksPath ""',
    "git config core.hooksPath ''",
    'git config --local core.hooksPath /tmp/none',
    'git config --global core.hooksPath /tmp/none',
    'git config --add core.hooksPath /tmp/none',
    'git config --replace-all core.hooksPath /tmp/none',
    'git config --unset core.hooksPath',
    'git config --unset-all core.hooksPath',
    'git config --local --unset core.hooksPath',
    'git config --global --unset-all core.hooksPath',
    'git config set core.hooksPath /tmp/none',
    'git config set --local core.hooksPath /tmp/none',
    'git config unset core.hooksPath',
    'git config unset --global core.hooksPath',
    'git config --get --unset core.hooksPath',
    'git config --get core.hooksPath --replace-all',
    'git config --edit core.hooksPath',
    'git config core.hooksPath `echo /tmp/none`',
    'git config core.hooksPath {x}',
    "git config core.hooksPath '>x'",
    'git config core.hooksPath ">x"',
    "git config core.hooksPath '2>&1'",
    'git config core.hooksPath "<x"',
    "git config core.hooksPath '&>x'",
    "git config core.hooksPath '>/dev/null'",
    'git config core.hooksPath /x 2>&1',
    'git config --file x --unknown-option core.hooksPath',
    'git config --type bool core.hooksPath true',
    'git -C /tmp/x config core.hooksPath /tmp/none',
    'git -c core.hooksPath=/dev/null config --get core.hooksPath',
    'git -c core.hooksPath=/dev/null status',
    'git config CORE.HOOKSPATH /tmp/none',
    'echo /x | xargs git config core.hooksPath',
    'echo /x | xargs -n1 git config --local core.hooksPath',
    'cmd //c git config core.hooksPath (x)',
    'echo /x | xargs cmd //c git config core.hooksPath',
    'echo /x | xargs cmd //c "git config core.hooksPath"',
  ]) {
    assert.equal(git('bead/x', c), 2, c);
  }
});

test('blocks a PowerShell group value after core.hooksPath', () => {
  assert.equal(run('guard-git.mjs', pwsh('git config core.hooksPath (Get-Location)'), 'bead/x'), 2);
  assert.equal(run('guard-git.mjs', pwsh('git config --get core.hooksPath'), 'bead/x'), 0);
  assert.equal(
    run(
      'guard-git.mjs',
      pwsh("Start-Process git -ArgumentList 'config','core.hooksPath','()'"),
      'bead/x',
    ),
    2,
  );
  assert.equal(run('guard-git.mjs', pwsh('cmd /c git config core.hooksPath (x)'), 'bead/x'), 2);
  assert.equal(
    run('guard-git.mjs', pwsh('cmd /c "git config core.hooksPath" (Get-Location)'), 'bead/x'),
    2,
  );
});

test('follows checkout/switch inside one command', () => {
  assert.equal(git('bead/x', 'git checkout main && git commit -m x'), 2);
  assert.equal(git('bead/x', 'git switch main; git push'), 2);
  assert.equal(git('main', 'git checkout -b bead/y && git commit -m x'), 0);
  assert.equal(git('main', 'git switch -c bead/y && git push -u origin bead/y'), 0);
});

test('ignores words inside quotes and heredocs', () => {
  assert.equal(
    git('bead/x', 'git commit -m "blocks gh pr merge and -n and git push origin main"'),
    0,
  );
  assert.equal(git('bead/x', "git commit -m 'line1\ngh pr merge\nline3'"), 0);
  const heredoc =
    "git commit -F - <<EOF\nIt's done; gh pr merge later\ngit push origin main\nEOF\necho ok";
  assert.equal(git('bead/x', heredoc), 0);
  assert.equal(git('bead/x', 'git commit -m "x" && gh pr merge 1'), 2);
  assert.equal(git('bead/x', 'git commit -m x\ngh pr merge 1'), 2);
});

test('PowerShell quoting: backslash is not an escape', () => {
  const evt = pwsh('git commit -m "fix C:\\dir\\" ; git push origin main ; echo "x"');
  assert.equal(run('guard-git.mjs', evt, 'bead/x'), 2);
  const here = "git commit -m @'\ngh pr merge 3\n'@";
  assert.equal(run('guard-git.mjs', pwsh(here), 'bead/x'), 0);
});

test('round 2: prefixes, gh flags, backticks, checkout of a file', () => {
  assert.equal(git('bead/x', 'env git push origin main'), 2);
  assert.equal(git('bead/x', 'command git push origin main'), 2);
  assert.equal(git('bead/x', 'time git push origin main'), 2);
  assert.equal(git('bead/x', 'gh -R o/r pr merge 2'), 2);
  assert.equal(git('bead/x', 'echo `git push origin main`'), 2);
  assert.equal(git('main', 'git checkout src/a.rs && git commit -am x'), 2);
  assert.equal(git('bead/x', 'git commit -m "use `foo` here"'), 0);
  assert.equal(git('bead/x', 'git commit -F - <<EOF\nEOF\ngh pr merge 1'), 2);
});

test('normal agent commands are allowed', () => {
  const msg = "git add . && git commit -m \"$(cat <<'EOF'\nfeat: x\n\nIt's fine.\nEOF\n)\"";
  assert.equal(git('bead/x', msg), 0);
  assert.equal(git('bead/x', 'cd apps/api; git status'), 0);
  assert.equal(
    run('guard-git.mjs', pwsh('git commit -m x; if ($?) { git push -u origin bead/x }'), 'bead/x'),
    0,
  );
});

test('ignores unrelated commands', () => {
  assert.equal(git('bead/x', 'git status && cargo test 2>&1 | tail'), 0);
  assert.equal(git('main', 'git log --oneline -5'), 0);
  assert.equal(git('main', 'echo git push origin main'), 0);
});
