# Architecture Decision Records

An ADR records one important decision, why we made it, and what it costs.

## Rules

1. Copy [template.md](template.md) to `NNNN-short-title.md`. Use the next free number.
2. An agent can write an ADR with status **Proposed**. Only the human approver changes the status to **Accepted**.
3. Do not edit an accepted ADR to change the decision. Write a new ADR that supersedes it.
4. Write in Simplified Technical English (STE100): short sentences, active voice, one instruction in each sentence.
5. An ADR proposed after 2026-12-06 has at most 400 lines. Older ADRs keep their length. If the design is larger, split it into a decision ADR and a spec. The ADR PR adds a spec stub in `docs/specs/` with links and the status "to be completed in bead <id>". The bead that implements the ADR (for content, the validator bead) completes the spec. The ADR and the spec link to each other.
6. If two ADRs depend on each other, finalize the first (panel PASS, or merged) before the second goes to the panel. If this is not possible, one PR holds both.
7. Run the author self-review (`docs/factory.md` section 8) before each panel run of a PR that adds or changes ADRs.
8. Before you write the rule text, write a one-page decision record from [decision-record-template.md](decision-record-template.md). The skeptic checks what can be cut. The scope question "Can v1 be simpler?" goes to the human with the record. After both answers, the human or `pm` accepts it. See `docs/factory.md` section 7. This applies to every ADR.

## Index

| ADR | Title | Status |
|---|---|---|
| [0001](0001-technology-stack.md) | Technology stack and repository layout | Accepted |
| [0002](0002-offline-storage-and-sync.md) | Offline storage, content packs and event sync | Accepted |
| [0003](0003-telugu-fonts.md) | Telugu fonts | Accepted |
| [0004](0004-authentication-and-sessions.md) | Authentication, sessions and roles | Accepted |
| [0005](0005-hosting-deployment-and-tls.md) | Hosting, deployment and TLS | Accepted (parts superseded by ADR-0013) |
| [0006](0006-tts-model-credits-and-clip-replacement.md) | Text-to-speech model, credits and clip replacement | Accepted |
| [0007](0007-content-licence-and-source-use.md) | Content licence and source-use policy | Accepted |
| [0008](0008-content-schema.md) | Content schema for lexemes, kin terms, sources and verification | Accepted |
| [0009](0009-generated-audio-build-storage-and-pinning.md) | Generated audio: build, storage and pinning | Accepted |
| [0010](0010-lesson-and-quiz-format.md) | Lesson and quiz format, and the lesson engine | Accepted |
| [0011](0011-spaced-repetition-scheduler.md) | Spaced repetition scheduler | Accepted |
| [0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) | Alpha mode for draft lessons and draft audio | Accepted |
| [0013](0013-tls-at-the-front-reverse-proxy.md) | TLS at the front reverse proxy for the app host | Accepted |
| [0014](0014-publish-only-from-a-github-release.md) | Publish images only when a GitHub release is published | Proposed |
| [0015](0015-api-versioning.md) | API versioning with a path prefix | Proposed |
| [0016](0016-native-speaker-review-portal.md) | Native speaker review portal | Accepted |
| [0017](0017-render-audio-on-a-local-machine.md) | Render Telugu audio on a local machine and store it in GitHub releases | Accepted |
| [0018](0018-device-voice-for-dictionary-items.md) | Device voice for dictionary items with no approved clip | Proposed (amends ADR-0006, ADR-0012 and ADR-0017) |
| [0019](0019-blind-audio-review-in-the-portal.md) | Blind audio review in the portal | Proposed (amends ADR-0008, ADR-0009, ADR-0016 and ADR-0017) |
| [0021](0021-design-token-architecture.md) | Design token architecture: core, language skin and festival skin | Proposed |
