// Runs npm scripts one after the other, and also the ones after a script that fails, so that one
// run shows every failure. The exit code is 1 if a script failed.
//
//   node scripts/run-all.mjs <script>...
import { spawnSync } from 'node:child_process';

const failed = [];
for (const script of process.argv.slice(2)) {
  // npm sets npm_execpath, the path of its own program.
  const { status, signal } = spawnSync(
    process.execPath,
    [process.env.npm_execpath, 'run', script],
    {
      stdio: 'inherit',
    },
  );
  // A signal, for example Ctrl+C, stops the whole run.
  if (signal) process.kill(process.pid, signal);
  if (status !== 0) failed.push(script);
}
if (failed.length > 0) {
  console.error(`run-all: FAILED: ${failed.join(', ')}`);
  process.exitCode = 1;
}
