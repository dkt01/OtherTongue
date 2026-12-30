#!/usr/bin/env node
// Writes the result record of a bead session: metadata for the fields and a note for
// long text. The format is in docs/factory-queue.md, "Result record". The input is a
// JSON file, so that no long text is quoted in a shell.

import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { BD_ENV } from './factory-status.mjs';

const HELP = `Usage: node scripts/bead-result.mjs <bead-id> <record.json> [--session <id>]

Writes the result record of this session to the bead. A new record replaces the old one.
The session id is --session, else CLAUDE_CODE_SESSION_ID, else CODEX_THREAD_ID.

Fields of the JSON file:
  result          "ready", "question" or "stopped"
  pr              PR number, or null. "ready" needs a number.
  after_merge     List of the steps that are left after the merge, [] for none.
                  "ready" needs it.
  question        "question" only: the full question
  options         "question" only: 2 to 4 different answers
  recommendation  "question" only: your recommendation
  reason          "stopped" only: why the session stopped
  unsaved         "question" or "stopped" only: list of what is not committed or pushed

Exit codes: 0 done, 1 bd failed, 2 wrong arguments or invalid record (nothing written).`;

const COMMON = ['result', 'pr', 'after_merge'];
const FIELDS = {
  ready: COMMON,
  question: [...COMMON, 'question', 'options', 'recommendation', 'unsaved'],
  stopped: [...COMMON, 'reason', 'unsaved'],
};

/** An error in the arguments or the record. Nothing is written. */
class InvalidError extends Error {}

// Each field is one line of the note.
const oneLine = (text) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim();

function textField(value, name) {
  const text = typeof value === 'string' ? oneLine(value) : '';
  if (!text) throw new InvalidError(`${name} must be a string that is not empty`);
  return text;
}

function listField(value, name) {
  if (!Array.isArray(value)) throw new InvalidError(`${name} must be a list of strings`);
  return value.map((item, i) => textField(item, `${name}[${i}]`));
}

/** Returns the record with each text on one line. Throws InvalidError. */
function checkRecord(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new InvalidError('the record must be a JSON object');
  }
  const { result } = input;
  if (typeof result !== 'string' || !Object.hasOwn(FIELDS, result)) {
    throw new InvalidError('result must be "ready", "question" or "stopped"');
  }
  const unknown = Object.keys(input).filter((key) => !FIELDS[result].includes(key));
  if (unknown.length) {
    throw new InvalidError(`a "${result}" record cannot have: ${unknown.join(', ')}`);
  }

  const pr = input.pr ?? null;
  if (pr !== null && !(Number.isSafeInteger(pr) && pr > 0)) {
    throw new InvalidError('pr must be a positive integer or null');
  }
  if (result === 'ready') {
    if (pr === null) throw new InvalidError('a "ready" record needs pr');
    if (input.after_merge === undefined) {
      throw new InvalidError('a "ready" record needs after_merge ([] if no step is left)');
    }
  }

  const list = (name) => (input[name] === undefined ? [] : listField(input[name], name));
  const record = {
    result,
    pr,
    afterMerge: list('after_merge'),
    unsaved: list('unsaved'),
  };
  if (result === 'question') {
    record.question = textField(input.question, 'question');
    record.options = listField(input.options, 'options');
    const count = record.options.length;
    if (count < 2 || count > 4 || new Set(record.options).size !== count) {
      throw new InvalidError('options must have 2 to 4 different answers');
    }
    record.recommendation = textField(input.recommendation, 'recommendation');
  }
  if (result === 'stopped') record.reason = textField(input.reason, 'reason');
  return record;
}

/** The note with the long text, or null if the record has none. */
function formatNote(record, at) {
  const lines = [
    ...(record.question ? [`Question: ${record.question}`] : []),
    ...(record.options ?? []).map((option, i) => `Option ${i + 1}: ${option}`),
    ...(record.recommendation ? [`Recommendation: ${record.recommendation}`] : []),
    ...(record.reason ? [`Reason: ${record.reason}`] : []),
    ...record.unsaved.map((text) => `Not saved: ${text}`),
    ...record.afterMerge.map((step) => `After merge: ${step}`),
  ];
  // The last line keeps a note that is appended later out of the record.
  return lines.length ? [`result ${at}`, ...lines, 'end result'].join('\n') : null;
}

/** The arguments of the one bd call. It sets all the keys, so no old value stays. */
function updateArgs(id, record, session, at) {
  const metadata = {
    result: record.result,
    result_pr: record.pr ?? 'none',
    result_session: session,
    result_at: at,
    result_after_merge: record.afterMerge.length ? 'steps' : 'none',
  };
  const note = formatNote(record, at);
  return [
    'update',
    id,
    ...Object.entries(metadata).flatMap(([key, value]) => ['--set-metadata', `${key}=${value}`]),
    ...(note ? ['--append-notes', note] : []),
  ];
}

function runBd(args) {
  return spawnSync('bd', ['--sandbox', ...args], {
    env: { ...process.env, ...BD_ENV },
    encoding: 'utf8',
    // Less than the 120 s default limit of the Bash tool.
    timeout: 90_000,
    windowsHide: true,
  });
}

function readInput(argv, env, read) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { session: { type: 'string' } },
    });
  } catch (error) {
    throw new InvalidError(error.message);
  }
  const { values, positionals } = parsed;
  if (positionals.length !== 2) throw new InvalidError('give a bead id and a record file');
  const [id, file] = positionals;
  if (!/^[A-Za-z0-9][\w.-]*$/.test(id)) throw new InvalidError(`not a bead id: ${id}`);

  const session = values.session ?? (env.CLAUDE_CODE_SESSION_ID || env.CODEX_THREAD_ID);
  if (!session || !/^[\w.-]+$/.test(session)) {
    throw new InvalidError('no valid session id. Give --session <id>.');
  }

  let text;
  try {
    text = read(file);
  } catch (error) {
    throw new InvalidError(`cannot read ${file}: ${error.message}`);
  }
  let input;
  try {
    // Windows PowerShell writes a byte order mark.
    input = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new InvalidError(`cannot read ${file} as JSON: ${error.message}`);
  }
  return { id, session, record: checkRecord(input) };
}

/** Returns the exit code. */
export function main(
  argv,
  {
    run = runBd,
    out = console.log,
    err = console.error,
    env = process.env,
    now = () => new Date(),
    read = (file) => readFileSync(file, 'utf8'),
  } = {},
) {
  if (argv.includes('--help') || argv.includes('-h')) {
    out(HELP);
    return 0;
  }
  let input;
  try {
    input = readInput(argv, env, read);
  } catch (error) {
    if (!(error instanceof InvalidError)) throw error;
    err(`bead-result: ${error.message}\nNothing is written. See --help.`);
    return 2;
  }
  const { id, session, record } = input;
  const at = now().toISOString();
  const result = run(updateArgs(id, record, session, at));
  if (result.error?.code === 'ETIMEDOUT') {
    err(
      `bead-result: bd timed out. The record may or may not be written. ` +
        `Check with node scripts/bead.mjs ${id}, then run this command again if necessary.`,
    );
    return 1;
  }
  if (result.error) {
    err(`bead-result: could not run bd (${result.error.code})`);
    return 1;
  }
  if (result.status !== 0) {
    err(`bead-result: bd failed: ${result.stderr?.trim() || `exit ${result.status}`}`);
    return 1;
  }
  out(`${id}: wrote result "${record.result}" at ${at}`);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
