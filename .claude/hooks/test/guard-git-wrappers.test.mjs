// guard-git: wrappers, wrapped strings, other merge paths and Codex mode. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, bash, pwsh, git, useRepos, onMain, onBead } from './fixtures.mjs';

useRepos();

// ---------- guard-git: wrappers, wrapped strings and other merge paths ----------

// Each blocked command is checked in Claude Code mode and in Codex mode.
const BLOCKED = {
  'wrappers with options': [
    'timeout 60 gh pr merge 1',
    'timeout -s KILL 5 gh pr merge 1',
    'timeout --signal=KILL --kill-after 2 5 gh pr merge 1',
    'xargs gh pr merge < ids',
    'echo 1 | xargs -n1 gh pr merge',
    'xargs -I{} gh pr merge {}',
    'env -i gh pr merge 1',
    'env -u X gh pr merge 1',
    '/usr/bin/env - gh pr merge 1',
    'nice -n 10 gh pr merge 1',
    'sudo -u me gh pr merge 1',
    'sudo -E git push origin main',
    'sudo -Eu me timeout 5 gh pr merge 1',
  ],
  'shell keywords': [
    'if gh pr merge 1; then echo; fi',
    'true; then gh pr merge 1',
    '! gh pr merge 1',
    'for i in 1; do gh pr merge $i; done',
    'if true; then git push origin main; fi',
    'while ! gh pr merge 1; do sleep 1; done',
    'until false; do :; done; if false; then :; elif gh pr merge 1; then :; else gh pr merge 2; fi',
  ],
  'wrapped command strings': [
    'bash -c "gh pr merge 1"',
    "sh -c 'git push origin main'",
    'bash -lc "gh stack merge"',
    '/bin/bash -o pipefail -c "gh pr merge 1"',
    'eval "gh pr merge 1"',
    'cmd /c "gh pr merge 1"',
    'cmd //c gh pr merge 1',
    'cmd.exe /d /c "gh pr merge 1"',
    `bash -c "sh -c 'eval \\"gh pr merge 1\\"'"`,
    'eval eval eval eval eval eval eval eval gh pr merge 1',
  ],
  'merge URLs': [
    'curl -X PUT https://api.github.com/repos/o/r/pulls/2/merge',
    'curl.exe -X POST https://api.github.com/repos/o/r/merges',
    '/usr/bin/curl -X PUT https://api.github.com/repos/o/r/pulls/2/merge',
    'gh api -X POST repos/o/r/merges -f base=main -f head=x',
    'gh api -X POST repos/{owner}/{repo}/merges -f base=main -f head=x',
    'gh api -X PUT repos/{owner}/{repo}/pulls/2/merge',
  ],
  'GraphQL merge mutations': [
    "gh api graphql -f query='mutation{mergePullRequest(input:{}){clientMutationId}}'",
    "gh api graphql -f query='mutation{enablePullRequestAutoMerge(input:{}){clientMutationId}}'",
  ],
  'alias installs': [
    'gh alias import -',
    'gh alias import a.yml',
    'gh -R o/r alias import x.yml',
    'gh-stack alias sm',
    'gs alias sm',
    'gh stack alias sm',
  ],
};
const BLOCKED_PWSH = [
  'iex "gh pr merge 1"',
  "Invoke-Expression 'gh pr merge 1'",
  "Invoke-Expression -Command 'gh pr merge 1'",
  'cmd /c "gh pr merge 1"',
  'Start-Process gh -ArgumentList "pr merge 1"',
  "Start-Process -FilePath gh -ArgumentList 'pr', 'merge','1'",
  "Start-Process -Wait -NoNewWindow gh.exe 'pr merge 1'",
  'Start-Process gs -ArgumentList merge',
  'Start-Process gh-stack -ArgumentList "merge" -Wait',
  'Start-Process git -ArgumentList "push origin main"',
];

for (const [name, commands] of Object.entries(BLOCKED)) {
  test(`blocks ${name}`, () => {
    for (const c of commands) {
      assert.equal(git('bead/x', c), 2, c);
      assert.equal(run('guard-git.mjs', bash(c), 'bead/x', ['codex']), 2, `codex: ${c}`);
    }
  });
}

test('blocks PowerShell merge paths', () => {
  for (const c of BLOCKED_PWSH) {
    assert.equal(run('guard-git.mjs', pwsh(c), 'bead/x'), 2, c);
    // Codex reports every shell as "Bash".
    assert.equal(run('guard-git.mjs', bash(c), 'bead/x', ['codex']), 2, `codex: ${c}`);
  }
});

test('allows wrapped commands and merge text that is only data', () => {
  for (const c of [
    'timeout 60 cargo test',
    'echo a | xargs -n1 echo',
    'env -i FOO=1 npm test',
    'if git diff --quiet; then echo ok; fi',
    'bash -c "cargo test"',
    'bash scripts/x.sh -c "gh pr merge 1"',
    'eval "$(ssh-agent -s)"',
    'curl https://api.github.com/repos/o/r/pulls/2',
    'git commit -m "never run gh pr merge or curl .../pulls/2/merge"',
    "git commit -F - <<EOF\nbash -c 'gh pr merge 1'\nEOF",
    'bash -c \'git commit -m "never run gh pr merge"\'',
    'cmd /c git commit -m "a && gh pr merge 1"',
    'gh pr create --title x --body "do not run gh pr merge 3"',
    'gh pr view 3 --json mergeable',
    'gh stack unstack',
    'git merge bead/y',
    'grep -r "pulls/1/merge" docs',
    'echo gh pr merge',
  ]) {
    assert.equal(git('bead/x', c), 0, c);
  }
  for (const c of [
    'iex "git status"',
    'Start-Process gh -ArgumentList "pr view 1"',
    "git commit -m @'\ngh pr merge 3\n'@",
  ]) {
    assert.equal(run('guard-git.mjs', pwsh(c), 'bead/x'), 0, c);
  }
});

test('a cd inside a child shell does not carry over', () => {
  const commit = 'git commit -m x';
  const inChild = (dir) => `bash -c 'cd "${dir.replace(/\\/g, '/')}"'; ${commit}`;
  assert.equal(run('guard-git.mjs', bash(inChild(onBead), onMain), null), 2);
  assert.equal(run('guard-git.mjs', bash(inChild(onMain), onBead), null), 0);
});

test('Codex mode: merge text, interactive shells and new blocks', () => {
  const codex = (c) => run('guard-git.mjs', bash(c), 'bead/x', ['codex']);
  for (const c of [
    'git commit -m "never run gh pr merge"',
    'bash -i',
    "sh -c 'git push origin main'",
    'gh alias import a.yml',
    'gh api -X POST repos/o/r/merges',
  ]) {
    assert.equal(codex(c), 2, c);
  }
  assert.equal(codex('gh pr view 3'), 0);
});
