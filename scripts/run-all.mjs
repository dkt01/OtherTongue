// Runs npm scripts, and prints the whole output of each one when it ends. The scripts of one
// group run at the same time. "--then" starts the next group, which starts when the group before
// it ends. A script that fails does not stop the others, so one run shows every failure. The exit
// code is 1 if a script failed. If a signal ends a script, no next group starts, and this process
// ends with that signal.
//
// Each script writes straight to its own file, scratchpad/gate-logs/part-<script>.log in the
// current folder, so a run that hangs or is stopped keeps the output. The next run of the script
// writes over the file.
//
//   node scripts/run-all.mjs <script>... [--then <script>...]...
//
// The scripts of one group must not write the same files or use the same ports. Put a script
// with a time limit that a busy computer can break in its own group.
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { resolve as absolute, join } from 'node:path';

// Git ignores scratchpad/.
const LOGS = absolute('scratchpad', 'gate-logs');

/** Runs one script with its stdout and stderr in one file. */
function run(script) {
  return new Promise((resolve) => {
    const started = Date.now();
    // A file name cannot have ":" on Windows.
    const path = join(LOGS, `part-${script.replace(/[^\w.-]+/g, '-')}.log`);
    const log = openSync(path, 'w');
    process.stdout.write(`run-all: ${script} writes to ${path}\n`);
    // npm sets npm_execpath, the path of its own program. The output is a file, so a tool needs
    // FORCE_COLOR to keep its colors at a terminal.
    const child = spawn(process.execPath, [process.env.npm_execpath, 'run', script], {
      stdio: ['ignore', log, log],
      env: process.stdout.isTTY ? { ...process.env, FORCE_COLOR: '1' } : process.env,
    });
    child.on('error', (error) => writeSync(log, `${error.message}\n`));
    child.on('close', (status, signal) => {
      closeSync(log);
      const seconds = Math.round((Date.now() - started) / 1000);
      process.stdout.write(`run-all: ${script} ended after ${seconds} s\n`);
      process.stdout.write(readFileSync(path));
      resolve({ script, status, signal });
    });
  });
}

const groups = [[]];
for (const argument of process.argv.slice(2)) {
  if (argument === '--then') groups.push([]);
  else groups.at(-1).push(argument);
}
mkdirSync(LOGS, { recursive: true });
const results = [];
let signal;
for (const group of groups.filter((scripts) => scripts.length > 0)) {
  process.stdout.write(`run-all: started ${group.join(', ')}\n`);
  results.push(...(await Promise.all(group.map(run))));
  // A signal, for example Ctrl+C, stops the whole run.
  signal = results.find((result) => result.signal)?.signal;
  if (signal) break;
}
// Not zero also for a script that a signal ended (status null).
const failed = results.filter((result) => result.status !== 0).map((result) => result.script);
if (failed.length > 0) {
  console.error(`run-all: FAILED: ${failed.join(', ')}`);
  process.exitCode = 1;
}
if (signal) process.kill(process.pid, signal);
