# Contributing to Other Tongue

Thank you for your interest. Read this page before you open an issue or a pull request (PR).

## Ways to help

- **Report a bug** or **a content error** (wrong Telugu, wrong meaning, typo). Use the issue templates.
- **Suggest a feature.** Use the feature template.
- **Native speakers:** review words and lessons. Open a "Content error" issue, or ask in an issue to join content review.
- **Code and docs:** take an issue, then open a PR.

## Before you start work

1. Read [docs/plan.md](docs/plan.md) to see the current phase. Work outside the current phase usually waits.
2. Read the accepted decisions in [docs/adr/](docs/adr/README.md). Do not work against an accepted ADR. To change one, propose a new ADR.
3. Comment on the issue so that others know you are working on it.

## Pull requests

1. Make a branch from `main`. Name it `bead/<id>-<short-name>` or `<type>/<short-name>`.
2. Keep a PR small and about one thing.
3. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages, for example `feat(dictionary): search by romanization`.
4. Add or update tests for every behavior change.
5. All CI checks must pass.
6. Fill in the Review Packet in the PR template. It helps the maintainer review quickly.
7. A maintainer reviews and merges. Nobody merges their own PR.

## Development setup

See [docs/dev-setup.md](docs/dev-setup.md). In short, you need:

- Git
- Rust (stable, version pinned in `rust-toolchain.toml`)
- Node.js 22.23.4 or later (24 recommended)
- Python 3 with pre-commit
- Docker (for PostgreSQL and the full local stack, from Phase 2)

Development works on Windows, macOS and Linux.

To build and test, and to see what CI checks before your PR can merge, read [docs/building.md](docs/building.md).

## AI agents

This project uses AI agents (Claude Code) for most work. Agents follow [docs/factory.md](docs/factory.md). Human contributors are welcome and do not need to use agents. If you use an AI tool, you are responsible for the code you submit. Review it yourself before you open a PR.

## Writing style

Write docs in Simplified Technical English. See [docs/writing-guide.md](docs/writing-guide.md).

## Telugu content

- We teach the Telugu that people speak and write today. Record colloquial forms. Mark the register (casual, neutral, formal, old-fashioned).
- Give a source for new words and phrases.
- A native speaker must verify content before it goes into built-in lessons.
- Do not copy long passages from films, songs, books or websites. Short examples with a citation are fine.

## Code of conduct

Everyone in this project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree that your code contributions are licensed under the [BSD 3-Clause License](LICENSE).
