// Runs npm scripts, and prints the whole output of each one when it ends. The scripts of one
// group run at the same time. "--then" starts the next group, which starts when the group before
// it ends. A script that fails does not stop the others, so one run shows every failure. The exit
// code is 1 if a script failed.
//
//   node scripts/run-all.mjs <script>... [--then <script>...]...
//
// The scripts of one group must not write the same files or use the same ports. Put a script
// with a time limit that a busy computer can break in its own group.
import { spawn } from 'node:child_process';

/** Runs one script and keeps its stdout and stderr together, in the order that they arrive. */
function run(script) {
  return new Promise((resolve) => {
    const started = Date.now();
    const output = [];
    // npm sets npm_execpath, the path of its own program. The output is a pipe, so a tool needs
    // FORCE_COLOR to keep its colors at a terminal.
    const child = spawn(process.execPath, [process.env.npm_execpath, 'run', script], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.stdout.isTTY ? { ...process.env, FORCE_COLOR: '1' } : process.env,
    });
    child.stdout.on('data', (data) => output.push(data));
    child.stderr.on('data', (data) => output.push(data));
    child.on('error', (error) => output.push(Buffer.from(`${error.message}\n`)));
    child.on('close', (status) => {
      const seconds = Math.round((Date.now() - started) / 1000);
      process.stdout.write(`run-all: ${script} ended after ${seconds} s\n`);
      process.stdout.write(Buffer.concat(output));
      resolve({ script, status });
    });
  });
}

const groups = [[]];
for (const argument of process.argv.slice(2)) {
  if (argument === '--then') groups.push([]);
  else groups.at(-1).push(argument);
}
const results = [];
for (const group of groups) {
  process.stdout.write(`run-all: started ${group.join(', ')}\n`);
  results.push(...(await Promise.all(group.map(run))));
}
// Not zero also for a script that a signal ended (status null).
const failed = results.filter((result) => result.status !== 0).map((result) => result.script);
if (failed.length > 0) {
  console.error(`run-all: FAILED: ${failed.join(', ')}`);
  process.exitCode = 1;
}
