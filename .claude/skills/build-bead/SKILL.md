---
name: build-bead
description: Deliver one bead from claim to a PR that is ready for the human. Makes a worktree, sends the work to the correct builder agent, runs quality gates, opens the PR, runs the review panel, fixes findings, and writes the Review Packet. Use when asked to build, implement or deliver a bead by id. Argument is the bead id.
---

# /build-bead <bead-id>

Follow `docs/factory.md`. Do the steps in sequence. Find the cause of each failed command. Fix only a cause that you understand. Then run the command again. Count failures for each command. A failed retry after a fix counts as one failure. Stop and report after two failures of the same command for the same cause. Also stop and report after four failures of one command, whatever the cause. A sandbox or tool setup failure is not a test result. Correct the setup if you can do it inside the worktree, for example a missing dependency. If the sandbox blocks the gate, follow [Windows sandbox failures](../../../docs/codex.md#windows-sandbox-failures). Do not run a gate outside the sandbox. Never mark a gate passed without a successful run. Use one session for one bead (`docs/factory.md` section 10). For a stacked bead, also read `docs/stacked-prs.md`. Each time the session ends, also at each "stop and report", write the [Result record](#result-record).

Resolve the primary checkout from the first `worktree` record of
`git worktree list --porcelain`. Its sibling `OtherTongue-wt` directory is
the factory worktree root. In the commands below, `<factory-root>` means
that resolved absolute path, regardless of the current checkout. Use the
actual worktree as the working directory for every editing and test command.
Branch names and worktree paths use the short id. In them, `<id>` is the bead id without the `OtherTongue-` prefix. For example, bead `OtherTongue-jxl` has branch `bead/jxl-<slug>`.

## 1. Check the bead
0. Look for earlier work. Run `git fetch origin`, then `git branch -a --list "*bead/<id>-*"`. Find the PR with `gh pr list --state all --limit 1000 --json number,state,headRefName,labels --jq '.[]|select(.headRefName|startswith("bead/<id>-"))'`. Without `--limit`, the command reads only 30 PRs. If a branch or a PR exists, go to section 1b.
1. Run `node scripts/bead.mjs <id>`. The bead must have a description and acceptance criteria. Look for a `Model:` line in the description and the notes. If there is one, obey [Model line of a bead](../../../docs/factory.md#model-line-of-a-bead) for each subagent that does the work of the bead. If the session cannot use that model, tell the human. Add a bead note with the reason. Write a `stopped` record ([Result record](#result-record)). Then stop before you claim the bead. If the bead has no description, stop and report. If it has no acceptance criteria, do not write them yourself and do not end the session. Start `pm` as a subagent (description `<bead> intake r1 pm`) to write them. Add its note to the bead. Continue when the bead has criteria that `pm` wrote. Stop only if `pm` makes a `human` bead. Then write a `question` record ([Result record](#result-record)).
2. If the bead has label `human`, stop and report the blocker. Write a `question` record if the human can unblock the work by a choice. If not, write a `stopped` record ([Result record](#result-record)).
   - If the bead has an open blocking dependency, write a `stopped` record ([Result record](#result-record)) and stop. Exception: the notes say `stacked on <parent-id>` and that parent has an open PR.
   - If the notes say `stacked on <parent-id>`, the parent PR must have the label `ready for human`. If it has no open PR, or is not ready, stop.
   - To check, run `gh pr list --state open --json number,headRefName,labels --jq '.[]|select(.headRefName|startswith("bead/<parent-id>-"))'`.
   - Then run `git branch --list "bead/<parent-id>-*"` to find a local branch.
   - If the parent PR merged already, `pm` clears `stacked on`. The bead then builds from `origin/main`.
3. If the bead changes UI and no selected design exists in `design/<id>/`, stop. Run `ux-designer` first. Then run `accessibility` on its options and add its notes to `design/<id>/README.md`. Then make a bead with label `human` that asks the human to select an option, and wait. Write a `question` record ([Result record](#result-record)). Exception: do not stop if the design standard (`docs/design-standard/README.md`) answers each design question of the bead. The standard is then the selected design, and no options and no `human` bead are necessary (`docs/factory.md` section 2, station 3).
4. If the bead is an ADR bead, stop unless its `--design` field or its notes has an accepted section "Decision record". The section needs a skeptic answer and the human's scope answer. If one is missing, tell the orchestrator (`pm`, or the caller) to do these steps in order. The architect writes the record. The orchestrator runs `skeptic` on it. The orchestrator asks the human the scope question. If this session asks it or waits for the answer, write a `question` record ([Result record](#result-record)). See `docs/factory.md` section 7. To add to the notes, use `bd update <id> --append-notes`, because `--notes` replaces all notes. The `--design` flag replaces the whole field. Before you write it, follow `docs/factory.md` section 7 item 1.
5. Run `bd update <id> --claim`.

## 1b. Resume a bead
Do this when an earlier session started the bead. Do not make a second branch or PR.

1. Run `node scripts/bead.mjs <id>`. Read the notes. Do the `Model:` line check of section 1, step 1 (a resumed bead is already claimed). Use the PR from section 1, step 0. If there is more than one, use the one with the highest number.
2. If the PR merged, do section 8, steps 5 and 6. Then stop.
3. If the PR was closed without a merge, stop and report. Look in this chat and the bead notes for a human decision about any recorded escalation.
   - If the PR is open, the latest escalation record names that PR and its current head, and no human answer after that record accepts the findings or authorizes more fixes, finish section 8, step 1. Check this even if the bead lacks the `human` label, because the prior session may have stopped before adding it. Keep the label if already present. Use a temporary file outside the shared checkout for the packet until the bead worktree is verified. Then stop and report the open findings.
   - If the bead has label `human`, look in this chat for the human's answer. If there is none, stop and report ([Result record](#result-record): a `question` if the human can unblock by a choice). If there is one, log the exact words and the local date in a bead note. Then run `bd label remove <id> human` and continue.
4. Find worktrees with `git worktree list --porcelain`. The shared primary checkout must not be used for this bead. If the bead branch is in that checkout, preserve the work, report the conflict, and stop.
   - `<branch>` is the branch of this bead: the head branch of the PR, or the branch from section 1, step 0.
   - Not stacked: find the checkout holding `<branch>`. Verify that it is dedicated to this bead and is not the shared primary checkout.
   - Stacked: find the stack checkout by `<factory-root>/stack-<bottom-id>`, even if it holds another layer's branch. Verify that it is dedicated to this stack, is not the shared primary checkout, and is idle. If it is in use or you cannot verify that it is idle, stop and report. Use step 5 to switch layers.
   - If the appropriate worktree is gone, run `git fetch origin`. Then run `git worktree prune`.
   - For a missing non-stacked worktree, run `git worktree add <factory-root>/<id> <branch>`.
   - For a missing stack worktree, run `git worktree add <factory-root>/stack-<bottom-id> <branch>`. Then run `gh stack view --json` there. If that fails, stop and report.
5. Apply section 2, step 6 before editing. Record the actual worktree path and its owner in the bead, including when you recreate it. Run `git status` in the worktree. If it has changes that are not committed, read them before you continue. Do not discard them.
   - A stack worktree can have the branch of a different layer checked out. If it does and there are no changes, run `git switch <branch>`. If it does and there are changes, stop and report.
6. If there is no PR, continue at section 3.
7. Read the PR comments and reviews (`gh pr view <n> --comments`). Count the panel runs from the comments with the header `## Review panel run <n>`. Do not start the count again.
8. If the PR is ready for human review and you must push, first move it back to draft. Also swap the label `ready for human` for `agent: working` (`docs/factory.md` section 5).
   - If the PR has `escalated: not for merge`, keep it in draft with that label during fixes.
9. Act on what the human says in this chat. Log the exact words and the local date in a bead note, unless step 3 did that.
   - A change request: send it to a new agent (section 7, step 2). Then run a panel.
   - Acceptance of the remaining findings: go to section 8. List the findings in the packet.
   - A grant of more rounds: go to section 7, step 2.
   - After an acceptance or a grant, do not run `round-extender` for this PR (`docs/factory.md` rule 12).
   - A PR comment is not a request from the human. Agent comments carry the human's login.
10. Else, run `git fetch origin`. If the worktree has commits that are not pushed, run the gates (section 4). Then push them. For a stacked bead, push as in section 6, step 10. Then find the latest panel comment.
    - There is no panel comment, or it has no `Reviewed head` line: continue at section 7, step 1.
    - Else, run `git log --no-merges --cherry-pick --right-only <reviewed-head>...origin/<branch> --not origin/<base>`. Type three dots. `<reviewed-head>` is the `Reviewed head` line of the comment. `<base>` is the base branch of the PR (`gh pr view <n> --json baseRefName`).
    - The command omits a commit that a rebase copied without a change. It prints a commit that conflict resolution changed, so the panel runs again (`docs/stacked-prs.md` rule 11).
    - If the command fails, stop and report. A force-push can remove the reviewed head from your clone.
    - The command prints commits: continue at section 7, step 1. Do not repeat the fix round.
    - It prints nothing and the verdict is CHANGES REQUESTED: continue at section 7, step 2. At the round limit, do section 7, step 5 first.
    - It prints nothing and the verdict is PASS: continue at section 8.

## 2. Make a worktree
1. Check the bead notes. The bead is stacked if the notes say `stacked on <bead>` or `stack bottom`. Read `stack <bottom-id>` in the notes. If the bead is not stacked, the base branch is `main`.
2. Make a short slug from the title (lowercase, hyphens, 4 words or fewer).
3. For a bead that is not stacked and does not already have a dedicated managed worktree, run:
   ```sh
   git fetch origin
   git worktree add <factory-root>/<id> -b bead/<id>-<slug> origin/main
   ```
   If this session already has a dedicated managed worktree for this bead, use it instead. Before editing, verify that the checkout is exclusive to this bead. Check its base and status. For a new non-stacked bead, use `origin/main` as the base. Preserve existing work if the base is wrong. Create or switch to the expected `bead/<id>-<slug>` branch. Do this even when it is not detached. If switching would disturb other work, stop and report. Record the actual worktree path and whether the factory or the host manages it in a bead note. Check that the checkout and Git metadata are writable.
4. A stack has ONE worktree: `<factory-root>/stack-<bottom-id>`, named after the bottom bead. Only one agent at a time works in it.
   - Bottom layer: run `git worktree add <factory-root>/stack-<bottom-id> -b bead/<id>-<slug> origin/main`. In that folder, run `gh stack init bead/<id>-<slug>`.
   - First child of a parent that is a plain branch and not in a stack: the parent branch is checked out in its own bead worktree.
     - Find the checkout holding the parent branch with `git worktree list`. Check its recorded path and ownership in the parent bead.
     - If a checkout holds it, check that `git status` shows it clean and that the branch is pushed.
     - If the factory owns the checkout and its path is verified, remove that exact worktree with [Remove a worktree folder](../cleanup/SKILL.md#remove-a-worktree-folder).
     - If the host owns it or ownership is unknown, do not remove it. Stop and report that its owner must release the branch.
     - If no checkout holds the parent branch, fetch the remote and verify that the local parent ref matches its pushed ref.
     - Run `git worktree add <factory-root>/stack-<bottom-id> <parent-branch>`.
     - In that folder, run `git switch -c bead/<id>-<slug>`.
     - Run `gh stack init <parent-branch> bead/<id>-<slug>`.
     - The stack worktree is the only place where the parent branch is edited.
   - Later layer: work in the stack worktree. Run `gh stack add bead/<id>-<slug>`. The branch must not exist yet. If the parent is in a stack that is not tracked locally, run `gh stack checkout <stack-number or parent PR number>` first.
   - If `gh stack init` fails with exit 5 ("already exists in a stack"), use `gh stack add`.
   - Run `git config rerere.enabled true` once. Run `git config remote.pushDefault origin` once.
5. Never run `gh stack view` without `--json`. Never run `gh stack checkout` without a stack number, PR number or branch name. Never run `gh stack modify`. Never run `gh stack submit` or `gh stack add` without `--auto` or a branch name. They wait for input. Never run `gh stack alias`. If the first `gh stack submit --auto` shows that stacked PRs are not enabled for this repository, stop. Record the exact message. Tell the human. The fallback is to build the later bead after the earlier PR merges.
6. Record the actual worktree path in the bead. State whether the factory or the host manages it. Do all bead work in that worktree. For a stacked bead, use the stack worktree. If a managed session already has an isolated worktree for this bead, use it instead under step 3. A branch in the shared checkout is not a worktree. If access to the worktree or Git metadata is blocked, request the needed access or report the blocker. Do not continue by editing the shared checkout. In a Claude Code background session, do NOT call the `EnterWorktree` tool. It always asks for approval for a path outside `.claude/worktrees/`, and nobody can answer in a background session, so the session stalls. An allow rule does not stop the prompt. Instead, run `cd <worktree>` in each shell command, or use absolute paths with `git -C <worktree>`. Give `git worktree add` an absolute path, not `../`. A session that is already isolated in a host-managed worktree refuses a path it cannot verify. This also applies after section 1b, step 4.

## 3. Build
Choose the builder from the files the bead changes:

| Area | Agent |
|---|---|
| `apps/api/`, migrations, Rust | `builder-rust` |
| `apps/web/`, `apps/site/`, `packages/` | `builder-web` |
| `content/` | `linguist` (or `corpus-collector` for new drafts) |
| Docs only | first build: do it yourself, unless the bead has a `Model:` line (section 1, step 1). Fix rounds: section 7, step 2. `docs-proofreader` reviews |
| Tests only | `qa` |

Set the Agent tool `description` of EVERY subagent to `<bead> <station> r<N> <agent>`, for example `6l7.42 build r1 builder-web`. Use the stations `design` (section 1, steps 3 and 4), `build`, `fix` and `extend`. See [Subagent description format](../../../docs/building.md#subagent-description-format).

Send the agent: the bead id, the worktree path, and the base branch. Do not paste what it can read for itself. Tell it to obey section 10 of this file. Tell it to end with a hand-off note in the bead (`docs/factory.md` section 10, rule 4). If the bead needs two areas, split it into two beads with `pm` first.

## 3b. Author self-review
This step applies to every PR that adds or changes ADRs, specs, rules or agent or skill prompts. Code-only PRs skip it. Before the first panel run, and before each later one, make the author (the builder, the architect, or you for docs-only beads) do the self-review in `docs/factory.md` section 8. The checks are: cross-references and numbers, each example against its rule, each term as in the sibling ADR or spec, and each new rule against its 3 nearest rules. Check that the builder reports it. For an ADR, also check the decision record, the 400-line limit and the order of sibling ADRs (`docs/factory.md` section 7).

## 4. Quality gates
CI is the full gate. Locally, run only the selected gates ([Local gates and CI](../../../docs/factory.md#local-gates-and-ci)). In the worktree, run each selected gate. All must pass before the PR opens, except a gate that the rules below let you list under "Ran only in CI".
- In a new worktree, run `npm ci` before the gates so that the JavaScript hooks have their dependencies.
- Run `git fetch origin`, then `npm run gates`. For a stacked bead, run `npm run gates -- --base <parent-branch>`. See [Local gates for the changed files](../../../docs/building.md#local-gates-for-the-changed-files).
- Run each command under `Run`, in the listed order, one at a time, not in parallel. Do not run the commands under `Skip`. Keep the `CI only` list for the Review Packet. For a long command, obey section 10.
- Run `pre-commit` with the `SKIP=` prefix and `node scripts/gate.mjs`, as the list prints it. A bare `pre-commit run` takes no heavy gate slot.
- The migration gate deletes the data of the `DATABASE_URL` database. Point `DATABASE_URL` at a database that you can lose.
- The client gates rewrite `packages/api-client` and add new files there to the git index. The last one fails while a regenerated client is not staged. Read the diff. If the change is correct, run `git add packages/api-client`, then run that gate again.
- If a gate fails on files that are unchanged from the base, find its cause. File it with `node scripts/tool-debt.mjs file ... --from <id> --blocks` (see `--help`). This makes or updates its bead and adds the blocking dependency. If the cause is a product bug, make a bug bead instead and run `bd dep add <id> <bug-id>`.
  - Normally, fix the problem in that tool-debt bead or bug bead before this PR opens.
  - Exception: if a tool-debt fix is inside the limit of `docs/factory.md` hard rule 3, put it in this PR. Name the tool-debt bead in the PR. When you close your bead, close the tool-debt bead first.
- Do not silently change a gate. Do not claim a pass without a run. A PR does not open while a selected gate fails, even for a failure on unchanged files. Stop and report it, or fix it first as the bullet above says.
- If a selected gate needs a missing tool or service, first try to install or start it. If the gate still cannot run here and a CI job runs it, list it in the packet under "Ran only in CI" with the reason. If no CI job runs it (`pre-commit`), stop and report.
- End-to-end tests: the list gives `npm run test:e2e:select -- --base <merge base>`. Run it on a random port, so that parallel sessions do not collide: `OT_E2E_PORT=$((20000 + RANDOM % 10000)) npm run test:e2e:select -- --base <merge base>`. In PowerShell, use `npm.cmd`: `$env:OT_E2E_PORT = Get-Random -Minimum 20000 -Maximum 30000; npm.cmd run test:e2e:select -- --base <merge base>`. If the run stops with `is already used`, run the same command again to get another port. Do not stop the program that holds the port. See [Selected end-to-end tests](../../../docs/building.md#selected-end-to-end-tests).
- If a browser does not start because its executable does not exist, or `playwright install` stops with `EEXIST`, run `node scripts/playwright-browsers.mjs --repair`. If it says that an install runs, wait, then run it again. If it finds no half-finished install, run `npx playwright install <browser>` with `PLAYWRIGHT_SKIP_BROWSER_GC=1`. Then run the tests again. Do not remove a browser folder or `__dirlock` yourself. See [End-to-end tests](../../../docs/dev-setup.md#end-to-end-tests).
- Do not run the full `npm run test:e2e` suite. CI runs it. If the bead is about a test that the selection does not run (for example the TTI budget), run that spec and project too.
- The PR can open as a draft after these pass. It is marked ready only with green CI on its head commit (section 8).

## 5. Docs
Check hard rule 9 in `docs/factory.md`. If the bead changes setup, build, configuration, deployment or operations, update the matching document in the same branch. Add any new document to `docs/README.md`. Say which docs changed in the Review Packet ("What changed").

## 6. Open the PR
If the bead changes the UI of `apps/web`, add screenshots to the packet after the PR exists (after step 3 or step 4 below). Upload them with `gh pr edit <pr-number> --body-file <file> --attach <image> ...`. Follow "Screenshots in a PR" in `docs/factory.md` section 5. If a fix changes a screen, take and upload new screenshots.

1. Commit with a Conventional Commit message that ends with `Refs: <id>`.
2. If the bead is not stacked, run `git push -u origin bead/<id>-<slug>`.
3. If the bead is not stacked, run `gh pr create --draft --label "agent: working" --base main --title "<plain-English title> (<short id>)" --body "<draft packet>"`. The PR stays a draft until section 8. Write the title as `docs/factory.md` section 5 says: plain English, no Conventional Commit prefix. Use the `/review-packet` skill to make the body. If the PR asks the native speaker a question, add the `Native speaker` row (`/review-packet` section 2b). If the PR must not merge until the native speaker answers, also add `--label "needs native speaker"` to this command.
4. If the bead is stacked, run `gh stack submit --auto`. It pushes and opens the PR as a draft with the correct base. The title is a commit subject.
   - Run `gh pr edit <pr-number> --title "<plain-English title> (<short id>)" --body "<draft packet>"`.
   - For a layer above the bottom, make the first line of the body `Stacked on #N (merge #N first)`. `N` is the PR number of the layer below. The bottom PR has no such line.
   - If the PR asks the native speaker a question, add the `Native speaker` row. If the PR must not merge until the native speaker answers, run `gh pr edit <pr-number> --add-label "needs native speaker"`.
   - Run `gh pr edit <pr-number> --add-label "agent: working"`.
   - The PR stays a draft until section 8.
5. Each layer gets its own panel run and Review Packet. The bottom PR of the stack merges first. Never run `gh stack merge` or `gh pr merge`.
6. Before `gh stack sync`, `push` or `submit`, follow `docs/stacked-prs.md` rule 8. Write down the number of each PR that is ready. Move every open PR that the command can push to draft. Set the label `agent: working` for PRs that move back from ready. Keep `escalated: not for merge` on escalated PRs. Check `gh pr view <n> --json isDraft`. Stop if a PR is not a draft.
7. `gh stack rebase --upstack` rebases locally and pushes nothing. `gh stack push`, `gh stack sync` and `gh stack submit` push.
8. After the push, wait for CI (section 10). Refresh the packet and record the head SHA.
   - Run the panel again if the rebase needed conflict resolution. Run it again if `git rerere` replayed a resolution. In the output of `gh stack rebase --upstack`, `sync` or `submit`, look for `Resolved '<file>' using previous resolution`.
   - If the panel does not need to run again, return each PR that was ready before the push to `Ready for human review`. Use section 8 step 2.
9. If sync reports a divergence or a conflict, stop and report. `gh stack rebase --abort` restores all branches.
10. To fix a lower layer, do step 6 first. Work in the stack worktree. Run `git switch <branch>`. Commit the fix. Run `gh stack rebase --upstack`. Then run `gh stack push`. Then do steps 8 and 9.

## 7. Review panel and fix loop
1. Run `/review-panel <pr-number>`.
2. If the verdict is CHANGES REQUESTED, start a new author agent for the fix round. Choose it as in section 3. If the bead has a `Model:` line, pass that model to the fix agent (section 1, step 1). For a docs-only bead, use a new `general-purpose` agent. For an ADR, use a new architect agent. This also applies to a fix in a lower stack layer. Do not send a message to the earlier agent. Give it the bead id, the worktree path, the base branch, the PR number, the reviewed head SHA, and the BLOCKER and MAJOR findings. Also give the MINOR findings that are cheap to fix. Tell it to change only what its task needs, because each additional file can start a reviewer again. Tell it to obey section 10 of this file. Tell it to read the hand-off notes first, and to add its own note at the end. If section 3b applies, tell it to do the self-review too. Also give it each failed CI check. Tell it to also run each failed test in its project. A fix round runs only the selected gates of the fix: `npm run gates -- --base <reviewed head>` (stacked bead: add `--pr-base <parent-branch>`), then the commands under `Run` (section 4). Push. If the bead has a stacked child, fix with section 6, step 10. Do not use a plain push. A parent fix round and the build of its stacked child never overlap.
3. Each fix round ends with a new panel run. Panel run 1 is the first panel. Fix round 1 leads to panel run 2, and fix round 2 leads to panel run 3. Do a maximum of 2 fix rounds, unless step 5 extends them.
4. Panel runs 2 and later check only the fix, with fewer reviewers. [Panel runs 2 and later](../review-panel/SKILL.md#panel-runs-2-and-later) says which reviewers run and what each one gets.
   - A push after a PASS also needs a panel run (section 1b, step 10). Wait for CI first (section 10). Then collect all the changes: the cheap MINOR fixes, the CI fixes and the changes that the human asked for. Use a new author agent for the changes, as in step 2. Push one time. Then run one panel.
   - Give that panel the next run number. It is not a fix round.
5. After 2 fix rounds and their panel run, if a BLOCKER or MAJOR remains, do not label `human` yet. Run the `round-extender` agent with the PR number, the bead id and the number of fix rounds done (`docs/factory.md` rule 12). Log its verdict as a bead note (`bd update <id> --append-notes`) and as a PR comment.
   - `EXTEND`: do 1 more fix round with a panel run, as in steps 2 to 4. If a BLOCKER or MAJOR remains, call the agent again. The total is never more than 5 fix rounds.
   - `ESCALATE`: record the PR number, reviewed head SHA, and open findings with the verdict in the bead note and PR comment. Go to the escalation hand-off in section 8.
   - If the human gives a chat override for this PR (more rounds, or acceptance of the remaining findings), apply it yourself and do not call the agent again for this PR. Log the human's exact words and the local date. List accepted findings in the packet. If human-granted rounds end with a BLOCKER or MAJOR, record the exhausted grant, PR number, reviewed head SHA, and open findings in the bead note and PR comment. Go to the escalation hand-off in section 8.
   - For either hand-off in section 8, write the `Rounds` row of the Review Packet (`docs/factory.md` section 5). Put the totals in the row: panel runs, reviewer-runs, tokens and estimated cost. For tokens and cost, obey the rules in section 5, "Cost data for each panel run". Put the UTC start and end times in a bead note (`bd update <id> --append-notes`). Take them from the `/review-panel` report.

## 8. Hand off
1. **Escalation hand-off.** Apply this step after recording either escalation path in section 7. Check the head, draft state and labels with `gh pr view <pr-number> --json headRefOid,isDraft,labels`. If the head differs from the recorded head, stop and report. If needed, return the PR to draft with `gh pr ready <pr-number> --undo`. If the state labels differ from the escalated state, use one `gh pr edit` call to add `escalated: not for merge` if absent and remove `agent: working` and `ready for human` if present. If the repository lacks the label, create it first with `gh label create "escalated: not for merge" --color B60205 --description "Open BLOCKER or MAJOR findings need a human decision"`. Run `/review-packet <pr-number>` with Status `Escalated — open BLOCKER or MAJOR findings remain`. Add the label `human` to the bead if absent. The escalation note records why the label is needed. Its removal condition is a logged human decision about the open findings. Check CI as in section 10 and report its result with the open findings. Leave the PR in draft. Write a `question` record with the decision as its options ([Result record](#result-record)). Then stop for the human's decision.
2. **Ready hand-off.** Require a PASS on the latest reviewed changes or logged human acceptance of the remaining findings. Check that CI passes on the head commit (section 10, rules 2 and 3). CI is the only place where the full end-to-end suite runs. Run `/review-packet <pr-number>` to finalize the packet with Status `Ready for human review`. Run `gh pr ready <pr-number>` and swap the current state label for `ready for human` in one `gh pr edit` call (`docs/factory.md` section 5). For an escalated PR, remove `escalated: not for merge` in that swap. After the label `ready for human` is on the PR, write a `ready` record ([Result record](#result-record)).
3. Do not merge. Do not close the bead until the acceptance criteria are met.
4. Report: PR URL, risk tier, panel verdict, and the "Human, look at these" list.
5. After the human merges, the orchestrator does rule 8 of `docs/stacked-prs.md`. Then the orchestrator runs `gh stack sync` in each stack worktree where no builder works. Then the orchestrator does rules 9 to 12 of that file. Use the actual worktree path recorded in the bead. For a host-managed worktree, leave cleanup to the host or human; do not remove a different path. If ownership or the path cannot be verified, skip worktree deletion and report it. For a factory-created, non-stacked worktree, verify the recorded path, that it is clean and that no other session uses it. Remove a factory-created stack worktree only after the top PR merges. To remove a verified worktree, use [Remove a worktree folder](../cleanup/SKILL.md#remove-a-worktree-folder). Do not run `git worktree remove` without it: on Windows it can delete files outside the worktree. Run `bd close <id>` when the acceptance criteria are met. `/cleanup` does these steps for all merged PRs.
6. After the human merges, list the Python venvs, model downloads and caches that the bead created outside the worktree. Delete them. Check free disk space with `Get-PSDrive C` in PowerShell.

## Result record
A script reads this record to know how the session ended (`docs/factory-queue.md`). Write it as the last change to the bead, before your report. Write the JSON file in a temporary folder, not in the shared checkout. Then run this command in the bead worktree. If there is no worktree, run it in the shared checkout. The command changes no project file. To see the fields of the file, run the command with `--help`.

```sh
node scripts/bead-result.mjs <bead-id> <record.json>
```

In Codex, also give `--session`. A Codex session can inherit `CLAUDE_CODE_SESSION_ID`, and that value wins over `CODEX_THREAD_ID`. In a POSIX shell, add `--session "$CODEX_THREAD_ID"`. In PowerShell, add `--session $env:CODEX_THREAD_ID`.

- `ready`: the PR is ready for the human.
- `question`: the human can unblock the work by a choice. Give the full question, 2 to 4 options and your recommendation, so that the human can answer without the session log. This includes each question to the human and an escalated PR.
- `stopped`: a different failure or blocker stopped the session. Also use this result if the PR merged and the bead must stay open.

`after_merge` lists each step that is left after the merge. List each acceptance criterion that needs the merge. List the cleanup outside the worktree (section 8, step 6). For a stacked bead, list the stack steps of section 8, step 5 (rules 8 to 12 of `docs/stacked-prs.md`). Do not list the removal of the worktree or `bd close`. Use `[]` only if no step is left. The queue runner can then close the bead, if the conditions of [section 7 of the queue specification](../../../docs/factory-queue.md#7-what-the-runner-can-stop-delete-and-close) hold.

Write no record if the bead is closed. A turn that ends only to wait for a background command or subagent does not end the session.

If the prompt says "The factory queue started this session. Do not open a question dialog.", do not open a question dialog. To ask a question:

1. Save the work: if the selected gates pass, commit and push on the bead branch.
2. Write the `question` record. List in `unsaved` what you did not commit or push.
3. Report the question and what is not saved. Then end the turn.

## 9. Working with agents
1. A subagent runs to the end and then reports. It cannot pause to wait for the orchestrator, and it cannot start reviewer agents. A wait for its own moved command (section 10, rule 4) is not a report. Give it the full task. Run the review panel yourself.
2. Send a message only to an agent that is running or waits for its own command (`docs/factory.md` section 10, rule 2). A message to a running agent arrives at its next step, or after it finishes. After you send a late instruction, check that its next report covers it. Check the branch too: run `git fetch origin`, then `git log origin/<branch>`.
3. Run authors and reviewers in the background. Work on other beads while they run. A foreground subagent loses its moved commands when it ends (section 10, rule 4).
4. Tell each reviewer to read the branch with the diff file that the `/review-panel` brief names, or with `git show`. Do not check out the branch, because the working tree is shared.
5. After a subagent ends, file each `[DEBT]` line of its report (`docs/factory.md` section 4): `node scripts/tool-debt.mjs file ... --from <id>` (see `--help`). Put each value in single quotes. First remove each `'` from the value. This stops the shell from running the text. If the script lists a candidate for the same problem, run `node scripts/bead.mjs <candidate-id>`. This bead already filed it if the candidate has a `discovered-from` link to this bead, or a note `seen again <date> from <id>` with the id of this bead. Then skip it. Do not use `--seen-again` for a repeat from the same bead. Exception to these skip rules: record each intermittent CI failure of a new CI run (`docs/factory.md` hard rule 3). `/review-panel` files the lines of its reviewers, so do not file those.
6. In Claude Code, a notification can say that an agent `is waiting on its own background work`. It is not a report. Each time you get it, start a watchdog before you end your turn. Run `sleep 1800` with the `run_in_background` option of the Bash tool. This is the one exception to section 10, rule 1. The reason: if no message arrives, the agent continues only when its command ends. A command can hang, and then nothing wakes your session.
   - Keep one watchdog for each agent that waits. On a new notification from that agent, stop its old watchdog with `TaskStop`. Then start a new watchdog. Stop the watchdog when the agent reports.
   - If the watchdog ends first, read the end of the command output one time. The path is in the line that the agent wrote (section 10, rule 4). If you do not have the path, skip this step.
   - If the command only waits for a [heavy gate slot](../../../docs/building.md#heavy-gate-slots), do not stop it. Start a new watchdog.
   - Otherwise, stop the command of the agent with `TaskStop`. Use the task id that the agent wrote (section 10, rule 4). The agent then wakes and continues. Start a new watchdog.
   - Send the agent a message with `SendMessage` if you have no task id, or if `TaskStop` fails. Also send it if the watchdog after a stopped command ends with no notification. Tell the agent that the command did not pass. Tell it to report.
   - If the watchdog after that message also ends, stop the agent with `TaskStop`. Start a new agent for the same task (`docs/factory.md` section 10, rules 3 and 5).
   - A stopped command can leave child processes. Tell the agent to check for processes of that command before it runs it again. It stops only processes that it started. It reports a process that it cannot stop.
   - A stopped command is a failed command. Count it as a failure (see the failure limits at the start of this file).

## 10. Wait for CI and long commands
Each status check reads the whole context again. A subagent loses its cache after 5 minutes on one tool call. So use one blocking command, and obey these rules. They are for every agent.

1. Never use `sleep` or `Start-Sleep` to wait, except as the watchdog of section 9, rule 6. Do not write a loop that reads a status or an output file. A main session runs a long local command in the background, or with a tool timeout of 600000 ms. The full `npm test` is an exception, because it takes longer than 600000 ms. A main session never runs it in the foreground, only in the background. A subagent, or an agent with no background option, runs it in the parts of rule 5.
2. To wait for CI, use this command. The watch prints the whole table at each refresh, so its output is discarded. The second command prints each check with its link.
   - Main session: run it with the `run_in_background` option of the Bash tool. The harness tells you when it ends. Do other work, or end your turn.
     ```sh
     gh pr checks <pr-number> --watch --interval 30 >/dev/null; gh pr checks <pr-number>
     ```
   - Subagent: run it in the foreground, with a tool timeout of 290000 ms. The watch stops after 170 s, before the move in rule 4.
     ```sh
     timeout 170 gh pr checks <pr-number> --watch --interval 30 >/dev/null; gh pr checks <pr-number>
     ```
   - A tool with no background option uses the subagent form.
   - The `timeout` form needs Git Bash. In PowerShell, `timeout.exe` is a different program that fails at once. Use this command in PowerShell. A subagent uses a tool timeout of 290000 ms at most. If the command moves to the background, obey rule 4. If the tool stops it, run it again.
     ```powershell
     gh pr checks <pr-number> --watch --interval 30 > $null; gh pr checks <pr-number>
     ```
3. Read the result:
   - For an escalated PR, record the result and keep the draft, escalation label and packet status. Green CI does not clear the findings. Follow section 8, step 2 only after a later panel passes or the human accepts the findings in a logged override.
   - Exit 0: CI passed only if the head of the PR is your commit (`gh pr view <pr-number> --json headRefOid`) and the list has the jobs of the `CI` workflow, for example `Rust tests` and `Web tests`.
   - Exit 8: checks are pending. Run the command again.
   - `no checks reported`: CI did not register yet. Do the next step of your task, then run the command again. If you have no other step, run it again and count it. After 3 such results, run `gh pr view <pr-number> --json mergeable`, and report.
   - Exit 1 with failed checks: read each failed log with `gh run view <run-id> --log-failed`. The run id is in the link of the check. Do not filter the log.
     - A failed job can pass on a rerun with no code change, or fail on files that your bead did not change. In both cases, follow [hard rule 3](../../../docs/factory.md#3-hard-rules), "Intermittent CI failures". Do this also when a later push makes CI pass.
4. A subagent makes each tool call end in less than 180 s. Split a long run, and run all the parts (rules 5 and 6). Use a tool timeout of 290000 ms at most. Do not set `run_in_background`. A run that a timeout stops is not a pass.
   - In Git Bash, put `timeout 900` before a command that can hang. Exit 124 is not a pass. On Windows, `timeout` does not always end a command, because a child process can keep running.
   - Claude Code can move your command to the background, and the command still runs. For a background subagent, it can do this after 180 s, before the tool timeout. It also does this when a command reaches its tool timeout. A longer timeout does not prevent the move.
   - A moved command is not a failure. Do not start a second copy.
   - A foreground subagent loses its moved commands when it ends. If it cannot get a result before it ends, it reports that command as not passed.
   - Do the steps that do not need the result and do not change files that the command reads.
   - A background subagent with no such steps ends with one line that names the command, its task id and its output path. The moved-command message gives the id and the path. The agent then calls no tool. The completion notification starts it again. The main session stops a command that does not end. Before you run a stopped command again, check that no process of it is left (section 9, rule 6). Do not use `sleep`, and do not read the output file in a loop.
   - The command passed only if the notification shows that it passed. A background subagent writes its final report only after it has the result of each moved command.
5. When the selected gates have `npm test`, a subagent runs it as these parts, one call for each. The full run took 618 s on 2027-01-01. A split run, here or in rule 6, passes only if every part passes. The wrapper keeps the short [gate output](../../../docs/building.md#gate-output). The 180 s target of rule 4 is for the run of a part without a wait for a heavy gate slot. A slot wait or the load of other sessions can make a call longer. Then rules 4 and 6 apply. Use a tool timeout of 290000 ms for each call. Run the `content-tools` tests as 8 shards: one call for each value of `<i>` from 1 to 8. Run the infra tests (`test:infra`) as 6 shards in the same way, with `<i>` from 1 to 6. The shards divide the list of test files, so each new test file is in one shard.
   ```sh
   gate='node scripts/gate.mjs npm'
   $gate run test:hooks
   $gate test -w apps/web
   $gate test -w packages/lang-te
   $gate test -w packages/design-tokens
   $gate exec --offline -w packages/content-tools -- node --test --test-shard=<i>/8 'test/*.test.ts'
   $gate exec --offline -- node --test --test-shard=<i>/6 'infra/**/*.test.mjs'
   $gate run test:config
   $gate run test:release
   $gate run test:scripts
   ```
   Set `gate` again in each call, because shell variables do not last. The list must cover `test:ungated` and each workspace `test` script in `package.json`. Also run each part that the list does not have.
6. Other long runs of a subagent. A command that goes through `node scripts/gate.mjs` can wait for a [heavy gate slot](../../../docs/building.md#heavy-gate-slots), and the wait counts toward the tool timeout. If a tool timeout stops a command that waits for a slot, run the same command again. Do not change its parts or its shard count.
   - Pre-commit: read `.pre-commit-config.yaml` and run `node scripts/gate.mjs pre-commit run <hook-id> --all-files` in a separate call for each configured hook ID, except the hooks in the `SKIP=` prefix of `npm run gates`. Run `hook-tests` in its own call only if the `SKIP=` prefix does not list it. Do not skip another hook or replace it with a different command. The split run passes only if every hook passes. If a hook moves to the background, obey rule 4. Check the configuration on each run so that new hooks are included.
   - End-to-end: first count the tests. Run this command. It runs no test, but it can wait for a heavy gate slot.
     ```sh
     npm run test:e2e:select -- --base <merge base> --list | grep -E '^(Timing|Total|[A-Za-z]*Error):|\[webkit-only\]|^gate: .*FAILED'
     ```
     The shard count `<n>` is the number on the `Total:` line, divided by 50 and rounded up. If there is no `Total:` line, or the total is 0, the list failed. Then run it again without `grep` and read the error. Each run below has the `OT_E2E_PORT` prefix of section 4.
     - If `<n>` is 1, run `npm run test:e2e:select -- --base <merge base>` in one call.
     - Else, for each `<i>` from 1 to `<n>`, run one call with `--fully-parallel --shard=<i>/<n>`. Run them one at a time, because all shards in a worktree build into the same `apps/web/dist-e2e`.
     - The timing projects (`fold-time`, `tti`) depend on all the other projects, so a shard must not hold them. Do this if the `Timing:` line is not `none` and `<n>` is more than 1:
       - Add `--project='smoke-*' --project=chromium --project=webkit-only` to the list command and to each shard. Leave out `--project=webkit-only` if the first list has no `[webkit-only]` line.
       - Run the list command again with these options. Count `<n>` from its `Total:` line. If `<n>` is 1, make one call with the same `--project` options and no shard options.
       - Then, for each file on the `Timing:` line, run one more call with `--project=<file name without .spec.ts> --no-deps`.
     - A call that moves to the background is not a failure (rule 4). If a call is stopped while its tests run, by a timeout or for low memory, run that call again one time. If the same call is stopped a second time and it is a shard, run all the shards again with twice the `<n>`. If it is not a shard, or a call is stopped after you doubled `<n>`, stop and report.
     - All calls must pass.
   - Rust: run `node scripts/gate.mjs cargo test --locked --no-run` first. If it moves to the background, obey rule 4. If a timeout stops it, run it again. Cargo keeps the compiled parts.
   - Then run these parts, each with `node scripts/gate.mjs` before it. They cover each target that `cargo test` builds: `cargo test --locked --lib --bins`, `cargo test --locked --examples`, `cargo test --locked --doc`, and `cargo test --locked --test <name>` for every file `apps/api/tests/<name>.rs`. One call can have more than one `--test <name>`. Put these tests in groups that end in less than 180 s. Each file must be in one group.
