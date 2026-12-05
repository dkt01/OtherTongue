# Other Tongue

Other Tongue is an open-source app that teaches English speakers real-world, conversational Telugu, so they can talk with friends and family and understand films and other media.

> **Status:** Phase 0 (foundation). There is no app to use yet. See the [plan](docs/plan.md).

## What it will do

- Lessons on Telugu script, pronunciation, vocabulary, phrases and grammar, with a core track and separate applied and advanced tracks.
- A dictionary with Telugu script, romanization, English meanings, examples and audio.
- Interactive references: a family tree of relationship words, a script builder, and a numbers guide.
- An on-screen Telugu keyboard, so you do not need one installed.
- Offline use as a progressive web app (PWA).
- Teacher and student roles, with moderated community content.

Later, the same platform can support more languages (Hindi, Tamil, Japanese, Spanish).

## Project documents

| Document | Purpose |
|---|---|
| [docs/plan.md](docs/plan.md) | Phases, gates and architecture |
| [docs/adr/](docs/adr/README.md) | Architecture decisions |
| [docs/factory.md](docs/factory.md) | How AI agents build and review this project |
| [docs/writing-guide.md](docs/writing-guide.md) | How to write project docs |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute |
| [SECURITY.md](SECURITY.md) | How to report a vulnerability |

## How this project is built

AI agents do most of the work. Each agent has one role (builder, reviewer, designer, linguist and more). A human reviews and merges every pull request and approves every phase gate. Work items live in [beads](https://github.com/gastownhall/beads).

## License

Code: [BSD 3-Clause](LICENSE). The licence for language content will be decided in Phase 1.
