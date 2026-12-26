#!/usr/bin/env node
// Collects the changes of a release and builds its notes. It reads git, GitHub and bd. It
// publishes nothing and changes nothing on GitHub. Titles and PR text are data: nothing here
// runs them. See docs/building.md, "Release notes".

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { BD_ENV } from './factory-status.mjs';
import { compareVersions, packMode } from './release.mjs';

/** The categories of the full list, in the order of the text. */
export const CATEGORIES = [
  ['features', 'New features'],
  ['ui', 'UI updates'],
  ['content', 'Lessons and content'],
  ['bugs', 'Bug fixes'],
  ['performance', 'Performance'],
  ['accessibility', 'Accessibility'],
  ['security', 'Security and privacy'],
  ['backend', 'Back end'],
  ['debt', 'Tech debt'],
  ['tests', 'Tests and CI'],
  ['docs', 'Docs and project tools'],
  ['dependencies', 'Dependencies'],
];

/** The folder of the files of a release. Git ignores it. */
export const FOLDER = '.release-notes';
const RELEASES = 'apps/web/src/lib/whats-new/releases.json';
const NO_CHANGE = 'Users see no change in this release.';
const SUMMARY_HEADING = "## What's new";
const LIST_HEADING = '## All changes';

export const HELP = `Usage:
  node scripts/release-notes.mjs collect [--from <tag>] [--to <commit>] [--out <file>]
  node scripts/release-notes.mjs build --version <version> [--changes <file>]
      [--categories <file>] [--out <file>] [--deny <file>]
  node scripts/release-notes.mjs check <text file> --version <version> [--changes <file>]
      [--deny <file>]

collect  Writes the changes from the last release tag to a commit (default origin/main).
build    Makes the release text and checks it. It writes no file if the check fails.
check    Checks a finished text.

Default files are in ${FOLDER}/ at the repository root: changes.json, categories.json,
<version>.md and deny-list.txt (of the main checkout). The categories file is an object with one
entry for each change, by its ref:
  { "#12": "bugs", "1a2b3c4d": { "category": "docs", "line": "A plain line for readers." } }
Categories: ${CATEGORIES.map(([key]) => key).join(', ')}.
Exit codes: 0 done, 1 a failed check or command, 2 wrong arguments.`;

class Usage extends Error {}

function exec(command, args, { cwd, env } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) throw new Error(`Could not run ${command} (${result.error.code})`);
  if (result.status !== 0) {
    throw new Error(`${command} ${args[0]} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

const git = (context, ...args) => context.run('git', args, { cwd: context.cwd }).trim();

const commitId = (context, rev) =>
  git(context, 'rev-parse', '--verify', '--end-of-options', `${rev}^{commit}`);

// ---- Beads: only the type and the labels leave this function. ----

/** A map of short bead id to `{type, labels}`, or null if bd is not there. */
function readBeads(context) {
  try {
    const list = JSON.parse(
      context.run('bd', ['--readonly', '--sandbox', 'list', '--all', '--limit', '0', '--json'], {
        cwd: context.cwd,
        env: BD_ENV,
      }),
    );
    return new Map(
      list.map((bead) => [
        bead.id.replace(/^OtherTongue-/, ''),
        { type: bead.issue_type, labels: bead.labels ?? [] },
      ]),
    );
  } catch {
    context.err(
      'release-notes: no bead data (bd did not answer). ' +
        'The hints are missing and the bead-id check is weaker.',
    );
    return null;
  }
}

/** The ids of the `Refs:` lines of a commit message. */
function refsOf(message) {
  return [...message.matchAll(/^Refs:(.*)$/gim)].flatMap(([, ids]) =>
    ids
      .split(/[\s,]+/)
      .map((id) => id.replace(/^OtherTongue-/, ''))
      .filter((id) => /^[a-z0-9]{3,4}(\.\d+)*$/.test(id)),
  );
}

/** Each bead id that this project is known to have. */
function knownBeadIds(context, to, beads) {
  const log = git(context, 'log', '--format=%B', to);
  return new Set([...refsOf(log), ...(beads?.keys() ?? [])]);
}

// ---- collect ----

function lastTag(context, to) {
  const here = new Set(git(context, 'tag', '--points-at', to).split('\n'));
  const tags = git(context, 'tag', '--merged', to)
    .split('\n')
    .filter((tag) => {
      try {
        packMode(tag, String(tag.includes('-')));
        return !here.has(tag);
      } catch {
        return false;
      }
    });
  if (tags.length === 0) throw new Error(`No release tag before ${to}. Give --from.`);
  return tags.sort(compareVersions).at(-1);
}

/** The commits of `from..to`, oldest first, with the ref that names each one in the text. */
function commits(context, from, to) {
  const fields = context
    .run('git', ['log', '-z', '--reverse', '--format=%H%x00%s%x00%b', `${from}..${to}`], {
      cwd: context.cwd,
    })
    .split('\0');
  const list = [];
  for (let i = 0; i + 2 < fields.length; i += 3) {
    const [sha, subject, body] = fields.slice(i, i + 3);
    const pr = /\(#(\d+)\)\s*$/.exec(subject)?.[1];
    list.push({ sha, subject, body, pr: pr ? Number(pr) : null });
  }
  const uses = new Map();
  for (const { pr } of list) uses.set(pr, (uses.get(pr) ?? 0) + 1);
  return list.map((commit) => ({
    ...commit,
    ref: commit.pr && uses.get(commit.pr) === 1 ? `#${commit.pr}` : commit.sha.slice(0, 8),
  }));
}

/** The title and the text of each PR, in batches of one read-only GraphQL query. */
function prTexts(context, numbers) {
  const texts = new Map();
  for (let i = 0; i < numbers.length; i += 50) {
    const batch = numbers.slice(i, i + 50);
    const fields = batch.map((n) => `p${n}: pullRequest(number: ${n}) { body }`).join(' ');
    const query =
      'query($owner: String!, $name: String!) ' +
      `{ repository(owner: $owner, name: $name) { ${fields} } }`;
    const out = context.run(
      'gh',
      ['api', 'graphql', '-f', `query=${query}`, '-F', 'owner={owner}', '-F', 'name={repo}'],
      { cwd: context.cwd },
    );
    const { repository } = JSON.parse(out).data;
    for (const n of batch) texts.set(n, repository[`p${n}`]?.body ?? '');
  }
  return texts;
}

/** The title without the PR number, the bead ids and the commit type. */
export function plainLine(subject, beadIds) {
  let line = subject.replace(/\s*\(#\d+\)\s*$/, '');
  for (;;) {
    const group = /\s*\(([^()]*)\)\s*$/.exec(line);
    const ids = group?.[1].split(/[\s,]+/).filter(Boolean) ?? [];
    if (ids.length === 0 || !ids.every((id) => isBeadId(id, beadIds))) break;
    line = line.slice(0, group.index);
  }
  line = line.replace(/^[a-z]+(\([^)]*\))?!?:\s*/, '').trim();
  return line.charAt(0).toUpperCase() + line.slice(1);
}

const isBeadId = (word, beadIds) =>
  word.startsWith('OtherTongue-') ||
  /^(?=[a-z0-9]*[a-z])[a-z0-9]{3,4}(\.\d+)+$/.test(word) ||
  beadIds.has(word);

function areas(context, sha) {
  const files = git(
    context,
    ...['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', '-m', '--first-parent', sha],
  );
  const names = files.split('\n').filter(Boolean);
  return [
    ...new Set(
      names.map((file) => {
        const parts = file.split('/');
        const depth = parts[0] === 'apps' || parts[0] === 'packages' ? 2 : 1;
        return parts.slice(0, depth).join('/');
      }),
    ),
  ].sort();
}

export function collect(context, { from, to = 'origin/main' } = {}) {
  const end = commitId(context, to);
  const fromName = from ?? lastTag(context, end);
  const start = commitId(context, fromName);
  const list = commits(context, start, end);
  const beads = readBeads(context);
  const beadIds = knownBeadIds(context, end, beads);
  const texts = prTexts(context, [...new Set(list.flatMap((c) => (c.pr ? [c.pr] : [])))]);
  const changes = list.map(({ ref, sha, pr, subject, body }) => {
    const ids = [
      ...refsOf(body),
      ...[...subject.matchAll(/\(([a-z0-9.]+)\)/g)].map(([, id]) => id),
    ];
    const bead = ids.map((id) => beads?.get(id)).find(Boolean) ?? null;
    return {
      ref,
      sha,
      pr,
      title: subject,
      line: plainLine(subject, beadIds),
      text: pr ? texts.get(pr) : body.trim(),
      areas: areas(context, sha),
      bead,
    };
  });
  return { from: start, fromName, to: end, changes };
}

// ---- The parts of the text ----

/** The items of the version in the "What's new" file of the release commit, or null if the version has no entry. */
function summary(context, to, version) {
  if (!git(context, 'ls-tree', '--name-only', to, '--', RELEASES)) return null;
  const releases = JSON.parse(git(context, 'show', `${to}:${RELEASES}`));
  const entry = releases.find((release) => release.version === version);
  if (!entry) return null;
  if (!Array.isArray(entry.items)) {
    throw new Error(`The "What's new" entry of ${version} has no list of items.`);
  }
  return entry.items;
}

const summaryLines = (items) => (items?.length ? items.map((item) => `- ${item}`) : [NO_CHANGE]);

function buildNumber(context, to) {
  if (git(context, 'rev-parse', '--is-shallow-repository') !== 'false') {
    throw new Error(
      'This clone is shallow, so the build number is wrong. Run git fetch --unshallow --tags.',
    );
  }
  return git(context, 'rev-list', '--count', to);
}

// A title is data: no HTML and no link of its own on the release page. A backslash before
// "<" or "[" is doubled, so that it cannot cancel the added one. Other backslashes stay, because
// two of them look like a network share to the check.
const escape = (line) =>
  line.replace(/(\\*)([<[])/g, (match, slashes, mark) => `${slashes}${slashes}\\${mark}`);

/** The Markdown text. `categories` maps each ref to a key or to `{category, line}`. */
export function build(context, { data, categories, version }) {
  const keys = new Set(CATEGORIES.map(([key]) => key));
  const refs = new Set(data.changes.map((change) => change.ref));
  const problems = Object.keys(categories)
    .filter((ref) => !refs.has(ref))
    .map((ref) => `the categories file names ${ref}, which is not a change of the range`);
  const entries = data.changes.map((change) => {
    const value = categories[change.ref];
    const { category, line = change.line } =
      value && typeof value === 'object' ? value : { category: value };
    if (!category) problems.push(`change ${change.ref} has no category`);
    else if (!keys.has(category)) {
      problems.push(`change ${change.ref} has an unknown category (--help lists them)`);
    }
    return { ...change, category, line: String(line).replace(/\s+/g, ' ').trim() };
  });
  if (problems.length > 0) throw new Error(problems.join('\n'));

  const out = [SUMMARY_HEADING, '', ...summaryLines(summary(context, data.to, version))];
  out.push('', LIST_HEADING);
  for (const [key, title] of CATEGORIES) {
    const list = entries
      .filter((entry) => entry.category === key)
      .sort((a, b) => (a.pr ?? Infinity) - (b.pr ?? Infinity));
    if (list.length === 0) continue;
    out.push('', `### ${title}`, '');
    out.push(...list.map((entry) => `- ${escape(entry.line)} (${entry.ref})`));
  }
  out.push('', `App build: ${buildNumber(context, data.to)}`, '');
  return out.join('\n');
}

// ---- check ----

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function hasIpAddress(line) {
  if (/(?<![\d.])(\d{1,3}\.){3}\d{1,3}(?!\.?\d)/.test(line)) return true;
  const groups = line.match(/(?<![\w:])[\dA-Fa-f]{0,4}(:[\dA-Fa-f]{0,4}){2,8}(?![\w:])/g) ?? [];
  // A colon can follow an address, for example "at 2001:db8::1: broken".
  return groups
    .map((group) => group.replace(/(?<!:):$/, ''))
    .some((group) => group !== '::' && isIP(group) === 6);
}

const LOCAL_PATH = new RegExp(
  [
    String.raw`(?<![A-Za-z0-9])[A-Za-z]:[\\/]`, // a Windows drive
    String.raw`\\\\[A-Za-z0-9]`, // a network share
    String.raw`\bfile:[\\/]`,
    String.raw`(?<![\w/])~[\\/]`,
    String.raw`\$HOME\b|%[A-Z]+%`,
    String.raw`(?<![\w.:/-])(/[a-z])?/(home|Users|root|etc|var|tmp|opt|srv|mnt|media|usr|proc|dev|data|share|volume\d*)/`,
  ].join('|'),
);

/**
 * True if the line names a bead. A short id with only letters or only digits counts only where
 * an id stands, because it can also be a word or a number of the text.
 */
function hasBeadId(line, beadIds) {
  if (/OtherTongue-[a-z0-9]/.test(line)) return true;
  if (/(?<![\w.-])(?=[a-z0-9]*[a-z])[a-z0-9]{3,4}(\.\d+)+(?!\w)/.test(line)) return true;
  const epics = new Set([...beadIds].flatMap((id) => (id.includes('.') ? [id.split('.')[0]] : [])));
  return [...beadIds, ...epics].some((id) => {
    const numeric = /^[\d.]+$/.test(id);
    // The pattern above finds a child id that has a letter.
    if (id.includes('.') && !numeric) return false;
    const word = `(?<![\\w.-])${escapeRegExp(id)}(?![\\w-])`;
    if (!numeric && (/\d/.test(id) || epics.has(id))) return new RegExp(word).test(line);
    // Such an id can be an English word ("cap"), a PR number or a build number.
    const inList = `\\(([a-z0-9.]+, ?)*${word}(, ?[a-z0-9.]+)*\\)`;
    return new RegExp(`\\b[Bb]eads? #?${word}|${inList}`).test(line);
  });
}

/** The words of the deny list, or null if there is no list. */
function denyWords(file) {
  if (!existsSync(file)) return null;
  const content = readFileSync(file, 'utf8');
  // UTF-16, which PowerShell 5.1 writes with ">", would give words that never match.
  if (content.includes('\0')) throw new Error(`${file} is not UTF-8 text. Save it as UTF-8.`);
  return content
    .split('\n')
    .map((text, i) => ({ word: text.trim(), number: i + 1 }))
    .filter(({ word }) => word && !word.startsWith('#'));
}

/**
 * The forbidden strings of one line. The answer does not repeat the string, so that it can go
 * into a public place.
 */
export function forbidden(line, { beadIds = new Set(), deny = [] } = {}) {
  const found = [];
  if (hasIpAddress(line)) found.push('an IP address');
  if (/[^\s@]+@[^\s@]+\.[A-Za-z]{2,}/.test(line)) found.push('an email address');
  else if (/@[\w-]/.test(line)) found.push('an "@" name');
  if (LOCAL_PATH.test(line)) found.push('a local file path');
  if (hasBeadId(line, beadIds)) found.push('a bead id');
  for (const { word, number } of deny) {
    const pattern = `(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`;
    if (new RegExp(pattern, 'iu').test(line)) found.push(`the word of deny list line ${number}`);
  }
  return found;
}

/** The problems of a finished text. An empty list is a pass. */
export function check(context, { text, data, version, denyFile }) {
  const problems = [];
  const expected = commits(context, data.from, data.to);
  const beadIds = knownBeadIds(context, data.to, readBeads(context));
  const deny = denyWords(denyFile);
  if (!deny?.length) {
    context.err(
      `release-notes: warning: no deny list words at ${denyFile}. ` +
        'Home-network words and product names are not checked.',
    );
  }
  const lines = text.replace(/\r/g, '').split('\n');
  for (const [i, line] of lines.entries()) {
    for (const what of forbidden(line, { beadIds, deny: deny ?? [] })) {
      problems.push(`line ${i + 1} has ${what}`);
    }
  }

  const refs = new Map(expected.map((commit) => [commit.ref, commit]));
  const seen = new Map();
  const items = [];
  const order = CATEGORIES.map(([, title]) => `### ${title}`);
  let part = null;
  let category = -1;
  let last = 0;
  let filled = true;
  const numbers = [];
  for (const [i, line] of lines.entries()) {
    const at = `line ${i + 1}`;
    if (line === '') continue;
    if (numbers.length > 0) problems.push(`${at} comes after "App build"`);
    if (line === SUMMARY_HEADING && part === null) part = 'summary';
    else if (line === LIST_HEADING && part === 'summary') part = 'list';
    else if (line.startsWith('App build: ')) numbers.push(line);
    else if (part === 'summary') items.push(line);
    else if (part === 'list' && order.includes(line)) {
      if (!filled) problems.push(`${at}: the category before it is empty`);
      if (order.indexOf(line) <= category) problems.push(`${at}: the category order is wrong`);
      category = order.indexOf(line);
      last = 0;
      filled = false;
    } else {
      const ref = /^- .+ \((#\d+|[0-9a-f]{8})\)$/.exec(line)?.[1];
      if (part !== 'list' || category < 0 || !ref) {
        problems.push(`${at} is not a change under a category`);
        if (ref) seen.set(ref, (seen.get(ref) ?? 0) + 1);
        continue;
      }
      filled = true;
      seen.set(ref, (seen.get(ref) ?? 0) + 1);
      const pr = refs.get(ref)?.pr ?? Infinity;
      if (!refs.has(ref)) problems.push(`${at}: ${ref} is not a change of the range`);
      else if (pr < last) problems.push(`${at}: the PR numbers of the category are not in order`);
      last = pr;
    }
  }
  if (!filled) problems.push('the last category is empty');
  for (const ref of refs.keys()) {
    if (!seen.has(ref)) problems.push(`change ${ref} is missing or has no category`);
    else if (seen.get(ref) > 1) problems.push(`change ${ref} is there ${seen.get(ref)} times`);
  }
  const entry = summary(context, data.to, version);
  if (!entry) {
    context.err(`release-notes: warning: the "What's new" file has no entry for ${version}.`);
  }
  if (items.join('\n') !== summaryLines(entry).join('\n')) {
    problems.push(`the summary is not equal to the entry of ${version} in the "What's new" file`);
  }
  const build = `App build: ${buildNumber(context, data.to)}`;
  if (numbers.join('\n') !== build) problems.push(`the text must end with one line "${build}"`);
  return problems;
}

// ---- Command line ----

const OPTIONS = Object.fromEntries(
  ['from', 'to', 'out', 'changes', 'categories', 'version', 'deny'].map((name) => [
    name,
    { type: 'string' },
  ]),
);

function parse(argv) {
  try {
    return parseArgs({
      args: argv,
      options: { ...OPTIONS, help: { type: 'boolean', short: 'h' } },
      allowPositionals: true,
    });
  } catch (error) {
    throw new Usage(error.message);
  }
}

function versionOf(value) {
  const version = value?.replace(/^v/, '');
  try {
    packMode(`v${version}`, String(version.includes('-')));
  } catch {
    throw new Usage('Give --version X.Y.Z or X.Y.Z-alpha.N.');
  }
  return version;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function save(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function command(context, argv) {
  const { values, positionals } = parse(argv);
  const [name, ...rest] = positionals;
  if (values.help) {
    context.out(HELP);
    return 0;
  }
  if (!['collect', 'build', 'check'].includes(name) || rest.length !== (name === 'check' ? 1 : 0)) {
    throw new Usage('Give collect, build or check. Only check takes a text file.');
  }
  const root = git(context, 'rev-parse', '--show-toplevel');
  const path = (value, fallback) =>
    value ? resolve(context.cwd, value) : join(root, FOLDER, fallback);

  if (name === 'collect') {
    const data = collect(context, values);
    const file = path(values.out, 'changes.json');
    save(file, `${JSON.stringify(data, null, 2)}\n`);
    context.out(`${data.changes.length} changes from ${data.fromName} to ${data.to}: ${file}`);
    return 0;
  }

  const version = versionOf(values.version);
  const data = readJson(path(values.changes, 'changes.json'));
  // These go to git as revisions, so they must be commit ids and not options.
  if (![data.from, data.to].every((id) => /^[0-9a-f]{40,64}$/.test(id))) {
    throw new Error('The changes file has no commit ids. Run collect again.');
  }
  // The list is not in git, so a worktree uses the one of the main checkout.
  const common = git(context, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  const denyFile = values.deny
    ? resolve(context.cwd, values.deny)
    : join(dirname(common), FOLDER, 'deny-list.txt');

  const file = name === 'check' ? resolve(context.cwd, rest[0]) : null;
  const text = file
    ? readFileSync(file, 'utf8')
    : build(context, {
        data,
        categories: readJson(path(values.categories, 'categories.json')),
        version,
      });
  const problems = check(context, { text, data, version, denyFile });
  if (problems.length > 0) {
    // With no file, the ref of a line is the only way to find it.
    const lines = text.split('\n');
    for (const problem of problems) {
      const number = /^line (\d+)/.exec(problem)?.[1];
      const ref = number && /\((#\d+|[0-9a-f]{8})\)$/.exec(lines[number - 1])?.[1];
      context.err(`release-notes: ${problem}${ref ? ` (change ${ref})` : ''}`);
    }
    return 1;
  }
  if (name === 'check') {
    context.out('The text passes the check.');
  } else {
    const out = path(values.out, `${version}.md`);
    save(out, text);
    context.out(`The text passes the check: ${out}`);
  }
  return 0;
}

/** Returns the exit code. */
export function main(
  argv,
  { cwd = process.cwd(), run = exec, out = console.log, err = console.error } = {},
) {
  try {
    return command({ cwd, run, out, err }, argv);
  } catch (error) {
    err(`release-notes: ${error.message}`);
    if (!(error instanceof Usage)) return 1;
    err(HELP);
    return 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
