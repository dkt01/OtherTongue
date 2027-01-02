# Documentation

## For contributors

| Topic | Document |
|---|---|
| Set up a development machine | [dev-setup.md](dev-setup.md) |
| Build, test, and what CI runs | [building.md](building.md) |
| Set up `gh stack` for stacked PRs (optional) | [dev-setup.md, section 1](dev-setup.md#1-install-the-tools) |
| Dependency updates and advisories | [dependencies.md](dependencies.md) |
| How to contribute | [../CONTRIBUTING.md](../CONTRIBUTING.md) |
| Writing style (STE100) | [writing-guide.md](writing-guide.md) |
| Write a review batch for the portal and email (columns, categories, answer texts, example rows) | [../.claude/skills/content-batch/SKILL.md](../.claude/skills/content-batch/SKILL.md) |
| Draft the texts of a release: the "What's new" entry and the categorized release notes (`/release-notes`) | [../.claude/skills/release-notes/SKILL.md](../.claude/skills/release-notes/SKILL.md) |
| Send a review batch to the native speaker by email and read her reply | [review-email.md](review-email.md) |
| Run a review round through the portal, and the reviewer quick start | [review-portal.md](review-portal.md) |
| Telugu romanization rules (ISO 15919 and casual spellings) | [specs/romanization.md](specs/romanization.md) |

## For people who run the app

| Topic | Document |
|---|---|
| Configuration (all settings) | [configuration.md](configuration.md) |
| Sign-in, sessions, email reset and roles | Decisions: [ADR-0004](adr/0004-authentication-and-sessions.md). Alpha 1 tables, routes, error codes and rate limits: [specs/auth.md](specs/auth.md). Mail settings: [configuration.md, Mail](configuration.md#mail). Mail limits and alerts: [building.md, Mail limits and operations](building.md#mail-limits-and-operations). Breached-password list (source, licence, how to rebuild): [apps/api/data/README.md](../apps/api/data/README.md) |
| Event sync API: the routes, the form of an event, rejection reasons, status codes and limits | Decisions: [ADR-0002](adr/0002-offline-storage-and-sync.md). Details: [specs/sync.md](specs/sync.md) |
| Deployment (Docker Compose, Caddy, TLS, backups) | [deploy.md](deploy.md) (the ordered steps for the Alpha 0 stack and for Alpha 1 accounts and backups, then releases, API image, DNS and network, DNS updater, email DNS, Caddy, database backups, certificate (ACME client) and audio mirror). Decisions: [ADR-0005](adr/0005-hosting-deployment-and-tls.md), [ADR-0013](adr/0013-tls-at-the-front-reverse-proxy.md) (TLS at the front reverse proxy), [ADR-0014](adr/0014-publish-only-from-a-github-release.md) (publish images only from a GitHub release) |
| Operations (upgrades, restore, certificates, incidents) | [operations.md](operations.md) (a stub with the database backup part (restore test, job update and errors), the audio mirror part and notes on database migrations; the full runbook is bead OtherTongue-tqm.1) |

## Project and decisions

| Topic | Document |
|---|---|
| Plan, phases and gates | [plan.md](plan.md) |
| Architecture decisions | [adr/](adr/README.md) |
| One-page decision record that comes before an ADR | [adr/decision-record-template.md](adr/decision-record-template.md) |
| Spike reports | [spikes/](spikes/) |
| Automated screen-reader tests with NVDA and TalkBack: how and where each runs, and the limits (run steps: [building.md](building.md#screen-reader-tests)) | [spikes/0007-screen-reader-tests.md](spikes/0007-screen-reader-tests.md) |
| Manual screen-reader checklist for the Core track: VoiceOver (iOS and macOS), JAWS and a braille display (advisory) | [screen-reader-checklist.md](screen-reader-checklist.md) |
| Device voice check page: publish it and test the Telugu voice of a phone | [../apps/web/voice-check/README.md](../apps/web/voice-check/README.md) |
| KB-0 keyboard device check: run steps and Android results (throwaway spike) | [../spikes/keyboard-input/README.md](../spikes/keyboard-input/README.md) |
| TTS benchmark stack for Portainer: run steps (throwaway spike) | [../spikes/tts/bench/README.md](../spikes/tts/bench/README.md) |
| Audio render container: files, model file pins and version changes | [../tools/tts/README.md](../tools/tts/README.md) |
| Kinship: path notation, term rules, open questions | [specs/kinship.md](specs/kinship.md) |
| Content files: layout, fields, item IDs, verification, validator (proposed) | [ADR-0008](adr/0008-content-schema.md) |
| Language-teaching research and curriculum principles | [pedagogy.md](pedagogy.md) |
| Curriculum outline | [curriculum.md](curriculum.md) |
| Design standard of the app: principles, tokens, colors and the palette recipe, type, layout, components, motion, words in the interface, accessibility, [use without an account](design-standard/patterns/guest-mode.md), language skins and festival skins (has open decisions) | [design-standard/README.md](design-standard/README.md) |
| Generated tables of the design standard: each design token, the pair list, and the values and the contrast ratios of the Telugu skin. A build writes them from the token data, so do not edit them | [design-standard/reference/README.md](design-standard/reference/README.md). How to generate them: [building.md](building.md#design-token-data) |
| Festival decorations and culture notes: the `festival` record, the date rows, which day counts, the notice, the culture notes, the setting, offline use and how a language adds festivals (proposed; the human answered its questions on 2026-12-23) | Details: [specs/festivals.md](specs/festivals.md). Telugu list that the human accepted, dates of 2027, date sources and questions for the native speaker (draft, not native-verified): [../content/plans/2026-12-23-festivals.md](../content/plans/2026-12-23-festivals.md). Look: [design-standard/festivals.md](design-standard/festivals.md) |
| Lessons, quizzes, script items, the strict lesson mode, refreshers and the lesson engine | Decisions: [ADR-0010](adr/0010-lesson-and-quiz-format.md). Details: [specs/lessons.md](specs/lessons.md) (record fields, validator checks and the engine API) |
| Spaced repetition: the unit of review, the scheduler, the `srs.reviewed` event and due reviews in lessons | Decisions: [ADR-0011](adr/0011-spaced-repetition-scheduler.md). Details: [specs/spaced-repetition.md](specs/spaced-repetition.md) |
| Telugu audio: render on a local machine, the release store, the host copy, takedown, and what ships (accepted 2026-12-12) | Decisions: [ADR-0017](adr/0017-render-audio-on-a-local-machine.md), which amends [ADR-0009](adr/0009-generated-audio-build-storage-and-pinning.md) |
| Alpha mode: draft lessons, draft audio, the draft banner, Alpha 0 and Alpha 1 packs | Decisions: [ADR-0012](adr/0012-alpha-mode-draft-lessons-and-draft-audio.md). Details: [specs/lessons.md](specs/lessons.md), section "Alpha mode" |
| Dictionary: entries, the search index, match ranks and result order, digits and number words, categories, the entry page, the "unverified" label, the learned-words filter and the index budgets | Details: [specs/dictionary.md](specs/dictionary.md). Decisions: [ADR-0008](adr/0008-content-schema.md), [ADR-0010](adr/0010-lesson-and-quiz-format.md) section 4, [ADR-0018](adr/0018-device-voice-for-dictionary-items.md) (device voice for dictionary items with no approved clip, proposed) |
| Learner progress: the Phase 3 event types, the progress fold, learned words, redo, the fold time budget and the reset of Alpha 0 progress in Alpha 1 | Decisions: [ADR-0002](adr/0002-offline-storage-and-sync.md), [ADR-0010](adr/0010-lesson-and-quiz-format.md), [ADR-0011](adr/0011-spaced-repetition-scheduler.md). Details: [specs/progress.md](specs/progress.md) |
| Guest mode: use the app without an account, what a guest can use, and how guest progress moves into an account (proposed, partly built) | Decisions: [ADR-0002](adr/0002-offline-storage-and-sync.md), "Local databases". Details: [specs/guest-mode.md](specs/guest-mode.md) |
| Days practiced, the streak, the daily goal and "Welcome back.": the local day, the counts, when each part shows, the settings and the test cases (proposed) | Details: [specs/practice-days.md](specs/practice-days.md). The event `setting.changed`, which syncs the settings: [specs/progress.md, section 2.2](specs/progress.md#22-the-settings-of-the-learner). Limits and look: [design-standard/patterns/motivation.md](design-standard/patterns/motivation.md) |
| The "What's new" popup after an app update: the data file and the public rules of the release texts, when the popup shows, which message wins, and the size budget (proposed) | Details: [specs/whats-new.md](specs/whats-new.md). The event `release.seen`: [specs/progress.md, section 2.1](specs/progress.md#21-the-last-release-text-that-the-user-saw). Look, focus, motion and fixed texts: [design-standard/components/feedback.md](design-standard/components/feedback.md#whats-new) |
| Evidence: is the 1903 edition of Brown's dictionary public domain? (result: proof fails; use the 1852 edition) | [legal/brown-1903-public-domain.md](legal/brown-1903-public-domain.md) |
| Reviewer notice, contribution terms and privacy note for native speaker reviewers in the review portal (draft, lawyer check open) | [legal/reviewer-notice.md](legal/reviewer-notice.md) |
| Alpha 1 privacy note for learners: account, use without an account, progress and sync, problem reports, 18-month deletion, email provider, backups, rights, adults only (draft, lawyer check open) | [legal/alpha-1-privacy-note.md](legal/alpha-1-privacy-note.md) |
| Legal and privacy check of the US data center of the email provider (Zoho ZeptoMail): data processing addendum, transfers, what the provider stores, subprocessors, proposed data-location wording (bead 4be; draft, human approval and lawyer check open) | [legal/zeptomail-us-check.md](legal/zeptomail-us-check.md) |
| Legal and privacy review of caption data as evidence of modern words: L1 to L8, allowed and forbidden routes, grant text, lawyer items (bead 48ek.1; draft, lawyer check open) | [legal/media-captions.md](legal/media-captions.md) |
| Legal and privacy check of the festival date sources and of the questions for the readers: can a date with a source line ship, a result for each source, rules R1 to R8 for how festival content names a reader (R1, R3 and R4 not in force), the note for the reader, the answers of the human, lawyer items (beads cdta.30, cdta.77 and 3vg9; lawyer check open) | [legal/festival-sources-and-readers.md](legal/festival-sources-and-readers.md) |
| Alpha 1 problem reports: API, public issue fields, privacy, and credential options | [specs/problem-report.md](specs/problem-report.md) |
| Native speaker review portal: the `/review` page, answer export, how answers reach the batch files and retention (accepted 2026-12-12) | Decisions: [ADR-0016](adr/0016-native-speaker-review-portal.md), and [ADR-0019](adr/0019-blind-audio-review-in-the-portal.md) for blind audio review (proposed). Details: [specs/review-portal.md](specs/review-portal.md). JSON Schemas of the review set and the export: [content/schema/review/v1/](../content/schema/review/v1/), with examples in [content/fixtures/review-portal/](../content/fixtures/review-portal/) |
| Software factory rules (agents) | [factory.md](factory.md) |
| Orchestrator rules (main session) | [orchestrator.md](orchestrator.md) |
| Short rules for reviewer and specialist agents | [review-rules.md](review-rules.md) |
| Run factory sessions, also in parallel | [factory.md, section 10](factory.md#10-sessions-and-agent-contexts) |
| Factory queue: one request for many beads, the runner script, its limits, and how to answer parked questions (partly built: the record command, the queue commands and a runner that starts, parks and stops sessions) | [factory-queue.md](factory-queue.md) |
| Stacked PR rules (agents) | [stacked-prs.md](stacked-prs.md) |
| Use Codex with the project and the factory | [codex.md](codex.md) |
| Retrospective: why PRs #36 to #44 needed so many review rounds (with proposed changes) | [retro/2026-12-adr-review-cycles.md](retro/2026-12-adr-review-cycles.md) |
| Retrospective: factory token cost and telemetry gaps, 2026-12-05 to 2026-12-09 (with proposed changes) | [retro/2026-12-factory-efficiency.md](retro/2026-12-factory-efficiency.md) |

When you add a document, add it to this index in the same PR.
