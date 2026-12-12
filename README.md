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

## Get started

You need Git, Node.js 22.23.4 or later, Rust (rustup) and Python with pre-commit. [docs/dev-setup.md](docs/dev-setup.md) gives the install steps for Windows, macOS and Linux.

```sh
git clone https://github.com/dkt01/OtherTongue.git
cd OtherTongue
npm install
pre-commit install
npm run doctor                  # checks that your tools are ready
cargo run -p othertongue-api    # API on http://127.0.0.1:8080 (needs PostgreSQL, OT_DATABASE_URL_FILE and OT_PUBLIC_ORIGIN)
npm run dev:web                 # web app on http://localhost:5173 (in a second terminal)
```

The API needs a PostgreSQL database and two settings, `OT_DATABASE_URL_FILE` and `OT_PUBLIC_ORIGIN`: [docs/building.md, "Database"](docs/building.md#database).

| To do this | Read |
|---|---|
| Set up your computer | [docs/dev-setup.md](docs/dev-setup.md) |
| Build, test, and see what CI checks | [docs/building.md](docs/building.md) |
| Find any other document | [docs/README.md](docs/README.md) |
| Make your first contribution | [CONTRIBUTING.md](CONTRIBUTING.md) |

## Project documents

| Document | Purpose |
|---|---|
| [docs/README.md](docs/README.md) | Index of all documentation |
| [docs/plan.md](docs/plan.md) | Phases, gates and architecture |
| [docs/adr/](docs/adr/README.md) | Architecture decisions |
| [docs/factory.md](docs/factory.md) | How AI agents build and review this project |
| [docs/writing-guide.md](docs/writing-guide.md) | How to write project docs |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute |
| [SECURITY.md](SECURITY.md) | How to report a vulnerability |

## How this project is built

AI agents do most of the work. Each agent has one role (builder, reviewer, designer, linguist and more). A human reviews and merges every pull request and approves every phase gate. Work items live in [beads](https://github.com/gastownhall/beads).

## License

Code: [BSD 3-Clause](LICENSE). Language content in `content/`: [CC BY-SA 4.0](content/LICENSE), with the credit text and exceptions in [`content/NOTICE.md`](content/NOTICE.md) ([ADR-0007](docs/adr/0007-content-licence-and-source-use.md)). The raw seed lists in `content/seed/raw/` are under CC BY-SA 4.0 with the speaker's written permission; see [`content/seed/raw/README.txt`](content/seed/raw/README.txt). Fonts in `apps/web/public/fonts/`: SIL Open Font License 1.1, not BSD; see the `NOTICE.txt` and `OFL.txt` next to each font ([ADR-0003](docs/adr/0003-telugu-fonts.md)). The breached-password list in `apps/api/data/` is made from a SecLists file under the MIT licence, not the BSD 3-Clause licence of the code; see [`apps/api/data/NOTICE.txt`](apps/api/data/NOTICE.txt).
