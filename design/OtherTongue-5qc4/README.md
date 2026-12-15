# Try-out mockup (bead OtherTongue-5qc4)

A mockup of the learner app and of the native speaker review portal, to try on a phone and comment
on. The data is made up. Only the comments are kept.

## Run

From the repository root:

```bash
node design/OtherTongue-5qc4/server.mjs
```

Options: `--port <number>` (default 8765) and `--dir <folder>` for the comments (default
`OtherTongue-mockup-feedback` in your home folder). The server refuses a folder inside the
repository, because the repository is public.

- On the same computer, open `http://localhost:8765/`.
- On a phone on the same Wi-Fi, open `http://<this computer's address>:8765/`. On Windows,
  `ipconfig` shows the address. Windows can ask to allow Node.js on private networks. Allow it.
- The phone's browser says "Not secure", because the page uses plain `http`.
- Stop the server with Ctrl+C.

The server has no sign-in. Anyone on the same network can open the page and post a comment. Run it
only on a network that you trust, and stop it after the session.

## Comments

Comments are added to `comments.jsonl` in the comments folder, one JSON object on each line. If the
phone cannot reach the server, it keeps the comments and sends them later. "Menu", then "My
comments", has "Copy all" and "Download".

## Update the words and lessons

`data.js` is made from `content/`:

```bash
node design/OtherTongue-5qc4/make-data.mjs
npx prettier --write design/OtherTongue-5qc4/data.js
```

## Start again

The phone keeps the mockup's state. For a new person, use a private tab, or clear the site data.
