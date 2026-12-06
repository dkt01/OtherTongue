# Gate G0 report — Phase 0: Foundation & factory bootstrap

Date: 2026-12-05 · Gate bead: OtherTongue-v7v · Recommendation: **ADVANCE WITH CONDITIONS**

The conditions are two actions only the human can do, and three small follow-ups. See "Decision for the human".

## Criteria

| Criterion | Status | Evidence |
|---|---|---|
| ADRs approved by the human | **PARTLY MET** | ADR-0001 is Accepted (#1). ADR-0002 and ADR-0003 (#21) and ADR-0004 and ADR-0005 (#22) were reviewed, answered by the human and merged. Their `Status` field still says `Proposed`. The ADR rules say only the human changes it to `Accepted`. See decision 1 below, and check the open items in "Open work" first. |
| CI green and required on PRs | **MET** | CI is green on `main` (latest completed runs: success). The repository ruleset `main` (id 28803094, active, no bypass actors) requires a pull request, blocks force pushes and deletion, and requires the four CI jobs by name. The names match `.github/workflows/ci.yml`. Caveats: required approvals is 0 and "up to date" is off. Agents work through the same GitHub account as the human, so "the human merges every PR" rests on the guard hook (`.claude/hooks/guard-git.mjs`) and trust, not on GitHub. See decision 2. |
| One bead delivered through the pipeline with a useful Review Packet | **MET** | Pilot bead `iq3.12` (#20): worktree, builder, review panel, fix round, Review Packet, human merge. Later PRs (#21, #22, #24) used the same flow with 3, 4 and 1 panel runs. The pilot changed the process (fewer reviewers in later rounds, clean-up after merge). |
| Spike reports read and decisions recorded | **MET** | Five spikes in `docs/spikes/`. Fonts: ADR-0003. Offline and sync: ADR-0002. Passkeys and sign-in: ADR-0004. Keyboard: `docs/specs/keyboard.md` (#13). TTS: spike 0001 "Decision" (#24). Open: the phone and desktop voice check of spike 0001 (bead `iq3.7` stays open); passkey device tests wait for `othertongue.net` (ADR-0004 D2). |
| TTS approach chosen | **MET** | Human decision 2026-12-05: Indic Parler-TTS, with the credit line in `spikes/tts/samples/NOTICE.md`. Evidence: the native speaker's blind ratings (Parler rank 1, 24 of 27 clips OK; both SYSPIN voices fail). There is **no TTS ADR** yet; see follow-up 3. |

## Documentation

Due by G0 (table under hard rule 9 in `docs/factory.md`):

| Document | Status | Note |
|---|---|---|
| `docs/dev-setup.md` | MET | Exists. `doctor.mjs` was checked on Windows only (PR #8). |
| `docs/building.md` | MET | Exists. It names the four CI jobs, and the names match `.github/workflows/ci.yml`. |
| `docs/dependencies.md` | MET | Exists (#11). |
| ADRs for decisions with long-term effect | PARTLY MET | Five ADRs exist. TTS has no ADR (follow-up 3). |

Documents due later (`configuration.md`, `deploy.md` at G2; `operations.md` at G6) are not due yet. The ADRs already list what they must hold.

## Open work in this phase

| Bead | Status | What is left |
|---|---|---|
| `iq3.7` TTS spike | in progress | Device voice check on one Android phone, one iPhone and one desktop. Not blocking, because device voices are only the fallback. |
| `iq3.25` Measure human review minutes per PR | open (P3) | No data yet. Ask the human for a rough time per PR. |
| `nie` Email IIT Madras | open (P3, optional) | Does not block shipping Parler. |

Open `human` beads outside Phase 0, listed so nothing is lost: `uei.27` (ZeptoMail setup), `6l7.3` and `6l7.19` (keyboard device checks).

Open items inside the merged ADRs (not beads of Phase 0):

- ADR-0004 Q4: usernames accept Unicode. ZWNJ and ZWJ stay rejected. This is the author's reading of "UTF-8 characters". The human has not confirmed it.
- ADR-0005 Q1: still to check: CPU architecture, whether NAS ports 80 and 443 are free, whether the router WAN address is public (CGNAT), and the Xfinity inbound port 80 behaviour (unverified).
- ADR-0005 D4a and the Caddy deSEC plugin: not yet tested with the scoped token (`uei.5`).
- `plan.md` still names DuckDNS, "HTTP first" and the old passkey order. A bead exists for the update (`plan.md` PR after merges).
- Follow-up minors in `uei.18` and `uei.19`.

No open bugs (P0 or P1).

## Case against advancing (skeptic)

The skeptic found no blocker. Its strongest finding was an error in this report: the draft said `main` had no branch protection, but a ruleset exists. It is corrected above. The skeptic's other points:

1. ADRs 0002 to 0005 still say `Proposed`, although you answered and merged them. Only the status line is out of date (decision 1).
2. The UTC date slip happened again (bead `i3w.5` shows 2026-12-06). Bead `i3w.4` fixes only the #23 content. A new bead covers the cause.
3. No record proves that you, and not an agent, did the merges, because all PRs show the same account. This is trust-based (see criterion 2).
4. `plan.md` still says DuckDNS and "HTTP first". A bead exists.

Verified OK by the skeptic: the four job names match `building.md` and the ruleset; CI runs on all PRs (no path filters); the documents due at G0 exist; the Parler licence reasoning is written down; the TTS ADR bead exists. The skeptic's view: none of this blocks the gate.

## Factory health

Numbers come from `gh` and `bd`. They are rough: the factory does not record them yet.

- Merged PRs: 23 (#1 to #24, no #15). All went through a PR. The human merged them (trust-based; see criterion 2).
- PRs with a panel and a fix round: #8, #9, #20 (pilot), #21 (3 runs), #22 (4 runs), #24 (1 run). Small docs PRs had no panel.
- Defects found after merge: two known. (1) #23 used a UTC date (2026-12-06) in the keyboard spec and the plan; the fix is in bead `i3w.4`. (2) #14 kept MMS audio (non-commercial licence) in the PR history; it was squash-merged, so `main` does not hold it.
- Defects the panel found before merge: the panel found real majors in #21, #22 and #24. Examples: a human decision overridden by an agent (corrected), a security-notice budget flaw (fixed), and a wrong ASR figure in the TTS report (fixed).
- Beads closed: 24 of 25 Phase 0 children, in about two days.
- Agent prompt changes in this phase: fewer reviewers in later review rounds; accessibility reviewer added (#17); review packet layout (#10); PR labels for "ready for human" and "needs native speaker" (#16, #18, #19).
- Human minutes per PR: not measured (`iq3.25`).

## Decision for the human

Before you approve, do these two things:

1. **Accept ADRs 0002 to 0005.** Each file has `Status: Proposed`. You merged them after answering every question. If you accept them, change the status line in each file and in `docs/adr/README.md` to `Accepted (date)`, or tell me to do it for you.
2. **Confirm or correct ADR-0004 Q4** (ZWNJ and ZWJ in usernames).

One question for you, not a condition: do you want the ruleset to require 1 approving review? Agents and you share one GitHub account, so a review rule would need a second account (for example a bot or a collaborator). Today the hook is the only barrier to an agent merging. The skeptic asks this.

Follow-ups that do not block the gate:

3. Write a TTS ADR (ADR-0006): Parler as the build-time model, the credit line, how to regenerate a bad clip, and the maximum share of low clips. The bead is `OtherTongue-i3w.5`. It must exist before the first audio pack ships.
4. Agents must use the local date, not UTC (a bead exists; the slip happened twice).
5. Phase 1 starts with the content schema (`i3w.*`). `i3w.4` applies the native speaker's answers.

To approve: `bd human respond OtherTongue-v7v --response "approved"` (or close the gate bead). To send back: comment on the gate bead with what must change.
