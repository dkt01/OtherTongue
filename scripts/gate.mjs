// Runs a gate command with a short output when it passes (docs/building.md, "Gate output").
//
//   node scripts/gate.mjs <command> [args...]
//
// All output goes to a log file. A pass prints the log without the lines that only report a
// passing item (PASSING). A failure prints the whole log, or, if the log is too long for an agent
// tool (MAX_WHOLE), the log without the PASSING lines. The exit code is the one of the command.
//
// A heavy command (tests, clippy, pre-commit) first waits for one of the machine-wide slots of
// gate-slots.mjs. While memory is low, it also waits until no other heavy gate runs. It also
// waits for a short time after another heavy gate starts. Both waits need the memory check of
// gate-room.mjs. Then it warns if the machine has little free disk or memory.
// CI does neither. With the short output, a run that waited 1 s or more says how long, next to its
// last line.
import { spawn } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

import { room } from './gate-room.mjs';
import { isHeavy, takeSlot } from './gate-slots.mjs';

// An agent tool cuts off a longer output, and the failure can be in the part that it cuts.
const MAX_WHOLE = 25_000; // characters
const KEPT_LOGS = 20; // for each gate name

// The start of a suite of node --test. Only a pass hides it: in a failure it names the suite.
const SUITE_START = /^\s*▶ /;

// A pass hides only these lines, and SUITE_START. Every line that no pattern matches stays, so a
// warning stays. Add a pattern only for a line that says that one item is fine.
const PASSING = [
  /^\s+(ok|✓)\s+\d+ \[[\w-]+\] › /, // Playwright "list": a test that passed
  /^\s*✓ .*\(\d+ tests?\)( \d+m?s)?$/, // Vitest: a test file that passed
  /^\s*✔ .* \(\d+(\.\d+)?ms\)$/, // node --test: a test that passed
  /^ℹ (suites \d+|fail 0|cancelled 0|skipped 0|todo 0|duration_ms [\d.]+)$/, // node --test: totals of nothing
  /^\s+(Start at|Duration)\s/, // Vitest: times
  // Vitest: a tip about speed, 3 lines.
  /^Environment\s+\S+ was created \d+ times /,
  /^\s+create it once per worker with pool: /,
  /^\s+learn more: https:\/\/vitest\.dev\/guide\/improving-performance/,
  /^(dist|dist-e2e)\/\S+\s+[\d.,]+ kB( │ gzip:\s+[\d.,]+ kB)?$/, // Vite: a built file
  /^\d\d:\d\d:\d\d\s+[├└]─ /, // Astro: a built page
  // Content pack: a draft lesson, as every lesson is before the first strict release. A line
  // that also reports clips, or words that the alpha pack does not teach, stays.
  /^ {2}\S+: strict left out, alpha draft; not native-verified: [^;]*(; not taught in a kept lesson \(strict\): [^;]*)?$/,
];

/**
 * The text that a long failure prints: the log without PASSING lines. All other lines stay as
 * they are, with their spaces, blank lines and colors.
 */
export function withoutPassing(log) {
  return log
    .split('\n')
    .filter((line) => {
      const plain = stripVTControlCharacters(line).trimEnd();
      return !PASSING.some((pattern) => pattern.test(plain));
    })
    .join('\n');
}

/**
 * The text that a pass prints: the log without PASSING lines, npm headers, colors and extra
 * blank lines.
 */
export function shorten(log) {
  const kept = [];
  let header = false;
  for (const line of log.split(/\r?\n/)) {
    const plain = stripVTControlCharacters(line).trimEnd();
    // Before a script, npm 12 prints "npm notice run ...", and npm 11 prints
    // "> package@version script", then "> command". Playwright puts "[WebServer]" before a line
    // of its web server.
    if (/^(\[WebServer\] )?npm notice run /.test(plain)) continue;
    if (header && plain.startsWith('> ')) {
      header = false;
      continue;
    }
    header = /^> \S+@\S+ \S+$/.test(plain);
    if (header || SUITE_START.test(plain) || PASSING.some((pattern) => pattern.test(plain))) {
      continue;
    }
    if (plain === '' && (kept.length === 0 || kept.at(-1) === '')) continue;
    // Without color codes: a pass has nothing that they mark.
    kept.push(plain);
  }
  if (kept.at(-1) === '') kept.pop();
  return kept.join('\n');
}

/**
 * The program and arguments to start. For npm, this is the npm that runs this script. npm then
 * finds the tools of node_modules/.bin, so a gate command in package.json is "npm run <script>".
 * On Windows, npm and npx are .cmd files, which spawn cannot start without a shell. So there,
 * Node starts their script, from the npm that runs this script or else from the npm next to
 * node.exe. A shell would split or run the arguments.
 */
export function launch(
  [command, ...args],
  {
    npm = process.env.npm_execpath,
    node = process.execPath,
    platform = process.platform,
    exists = existsSync,
  } = {},
) {
  if (command === 'npm' && npm) return [node, [npm, ...args]];
  if (platform === 'win32' && (command === 'npm' || command === 'npx')) {
    const bin = npm ? dirname(npm) : join(dirname(node), 'node_modules', 'npm', 'bin');
    const cli = join(bin, `${command}-cli.js`);
    if (exists(cli)) return [node, [cli, ...args]];
  }
  return [command, args];
}

/** Removes old logs of this gate, so that a new one makes KEPT_LOGS. */
function prune(folder, name) {
  const own = new RegExp(`^${name.replaceAll('.', '\\.')}-\\d{8}T\\d{6}Z-\\d+\\.log$`);
  // The time is in the name, so the names sort from old to new.
  const logs = readdirSync(folder)
    .filter((file) => own.test(file))
    .sort();
  for (const file of logs.slice(0, -(KEPT_LOGS - 1))) rmSync(join(folder, file), { force: true });
}

async function run(argv) {
  // A command that a heavy gate starts is a part of that gate, so it takes no second slot.
  // The lifecycle name is the npm script that started this gate, which tells more than argv.
  const script = process.env.npm_lifecycle_event;
  let atStart = { warnings: [] };
  let waitedMs = 0;
  if (!process.env.CI && !process.env.OT_GATE_SLOT_HELD && isHeavy(argv, script)) {
    // Under npm exec the name is "npx", which is not a script.
    const command = script && script !== 'npx' ? `npm run ${script}` : argv.join(' ');
    const root = fileURLToPath(new URL('..', import.meta.url));
    const { settle } = room(root);
    const asked = Date.now();
    await takeSlot(command, { crowded: () => room(root).crowded, settle });
    waitedMs = Date.now() - asked;
    process.env.OT_GATE_SLOT_HELD = '1';
    // After the wait: the other gates change the free room while this one waits.
    atStart = room(root);
    for (const warning of atStart.warnings) console.log(warning);
  }
  const [program, args] = launch(argv);
  // CI keeps the full output. A person at a terminal keeps the live output. A gate inside
  // another gate adds its output to the log of that gate. OT_GATE=off turns this script off.
  if (process.env.CI || process.env.OT_GATE === 'off' || process.stdout.isTTY) {
    start(program, args, { stdio: 'inherit' }, (code, signal, error) => {
      if (error) console.error(`gate: cannot start the command: ${error.message}`);
    });
    return;
  }
  const name = (process.env.npm_lifecycle_event ?? argv[0]).replace(/[^\w.-]+/g, '-');
  // In the worktree, so that two worktrees never write the same file. Git ignores scratchpad/.
  const folder = join(fileURLToPath(new URL('..', import.meta.url)), 'scratchpad', 'gate-logs');
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const path = join(folder, `${name}-${stamp}-${process.pid}.log`);
  mkdirSync(folder, { recursive: true });
  prune(folder, name);
  const log = openSync(path, 'a');
  // Printed first too: a caller that stops the run early still knows where the output is.
  process.stdout.write(`gate: ${name} runs. Full log: ${path}\n`);
  const options = { stdio: ['inherit', log, log], env: { ...process.env, OT_GATE: 'off' } };
  start(program, args, options, (code, signal, error) => {
    if (error) writeSync(log, `gate: cannot start the command: ${error.message}\n`);
    closeSync(log);
    const output = readFileSync(path);
    const text = output.toString();
    // A tool timeout counts the wait too, so the caller must see it.
    const waited =
      waitedMs < 1000
        ? ''
        : `\ngate: waited ${Math.round(waitedMs / 1000)} s for a heavy gate slot before the command started.`;
    if (code === 0) {
      process.stdout.write(`${shorten(text)}${waited}\ngate: ${name} passed.\n`);
      return;
    }
    if (text.length <= MAX_WHOLE) {
      // The bytes of the log, with nothing left out.
      process.stdout.write(output);
    } else {
      process.stdout.write(
        `gate: the log is long, so passing lines are left out. The whole log is in the file.\n`,
      );
      process.stdout.write(withoutPassing(text));
    }
    const reason = signal ? `signal ${signal}` : `exit code ${code}`;
    for (const warning of atStart.warnings) process.stdout.write(`\n${warning}`);
    process.stdout.write(`${waited}\ngate: ${name} FAILED (${reason}). Full log: ${path}\n`);
  });
}

/** Starts the command and ends this process in the same way as the command ends. */
function start(program, args, options, report) {
  const child = spawn(program, args, options);
  // Stay alive until the command ends, and give it the signal. On Windows, Ctrl+C reaches the
  // command already, and kill() would end it with no time to stop its own processes.
  const forwarded = ['SIGINT', 'SIGTERM', 'SIGHUP'].map((signal) => {
    const forward = () => process.platform !== 'win32' && child.kill(signal);
    process.on(signal, forward);
    return [signal, forward];
  });
  let failed;
  child.on('error', (error) => (failed = error));
  child.on('close', (code, signal) => {
    for (const [name, forward] of forwarded) process.off(name, forward);
    const status = failed ? 1 : code;
    report(status, signal, failed);
    // Not process.exit(): it can cut off output that is still on its way to a pipe.
    if (signal) process.kill(process.pid, signal);
    else process.exitCode = status;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  if (argv.length === 0) {
    console.error('Usage: node scripts/gate.mjs <command> [args...]');
    process.exitCode = 2;
  } else {
    run(argv).catch((error) => {
      console.error(`gate: ${error.message}`);
      process.exitCode = 1;
    });
  }
}
