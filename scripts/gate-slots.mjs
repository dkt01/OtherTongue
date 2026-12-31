// Limits the heavy gates that run at the same time on one machine, across all sessions and
// worktrees (docs/building.md, "Heavy gate slots"). scripts/gate.mjs uses it.
//
// A slot is a name that only one process can listen on: a named pipe on Windows, a port of
// 127.0.0.1 elsewhere. The operating system frees it when the holder ends, also when the holder
// is killed. So no file is left behind, and no process id is checked. A holder answers each
// connection with who it is.
import { connect, createServer } from 'node:net';

const DEFAULT_LIMIT = 3;
// The port of slot 1 is the next one. On Windows the number is only a part of the pipe name.
// Above the random OT_E2E_PORT values that agents pick (20000 to 30000), and below the ports that Linux, macOS
// and Windows give to other programs.
const DEFAULT_SPACE = 31_300;
const MAX_SPACE = 65_535 - 99; // the port of the last possible slot is still a port
const POLL_MS = 2000;
const REPORT_MS = 60_000; // print the holders again after this time

/**
 * True for a run that loads the machine for minutes: tests, clippy, pre-commit. `script` is the
 * npm script that started the run. A test script is heavy also when its command does not show it,
 * except with --print, which only prints a selection of tests.
 */
export function isHeavy(argv, script = '') {
  return (
    (/^test(:|$)/.test(script) && !argv.includes('--print')) ||
    /(^|[\\/])pre-commit(\.exe)?$/.test(argv[0]) ||
    argv.some((arg) => /^(test(:.*)?|--test|clippy)$/.test(arg))
  );
}

/** The number of slots. 0 turns the limit off. */
function limitFrom(value, log) {
  if (value === undefined || value === '') return DEFAULT_LIMIT;
  if (/^\d{1,2}$/.test(value)) return Number(value);
  log(`gate: OT_GATE_SLOTS must be a number from 0 to 99. The limit is ${DEFAULT_LIMIT}.`);
  return DEFAULT_LIMIT;
}

/** The number that the slot names start from. Only tests set it. */
function spaceFrom(value, log) {
  if (value === undefined || value === '') return DEFAULT_SPACE;
  if (/^\d{1,5}$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_SPACE) {
    return Number(value);
  }
  log(`gate: OT_GATE_SLOT_SPACE must be a number from 1 to ${MAX_SPACE}. It is ${DEFAULT_SPACE}.`);
  return DEFAULT_SPACE;
}

function address(space, slot) {
  return process.platform === 'win32'
    ? { path: `\\\\.\\pipe\\othertongue-gate-${space}-${slot}` }
    : { host: '127.0.0.1', port: space + slot };
}

/** Takes one slot. Resolves to the server that holds it, or to the error code. */
function listen(space, slot, holder) {
  return new Promise((resolve) => {
    const server = createServer((socket) => {
      socket.on('error', () => {});
      socket.end(JSON.stringify(holder));
      socket.unref();
    });
    server.once('error', (error) => resolve({ error: error.code }));
    server.listen(address(space, slot), () => {
      // The slot must not keep the process alive after its command ends.
      server.unref();
      resolve({ server });
    });
  });
}

/** Asks the holder of a slot who it is. */
function ask(space, slot) {
  return new Promise((resolve) => {
    let text = '';
    const socket = connect(address(space, slot));
    const done = () => {
      clearTimeout(timer);
      socket.destroy();
      try {
        const { pid, command, folder, since } = JSON.parse(text);
        // Without control characters: the text goes to a terminal.
        const clean = (value) => String(value).replace(/\p{Cc}/gu, ' ');
        resolve(
          `pid ${clean(pid)}, since ${clean(since)}, "${clean(command)}" in ${clean(folder)}`,
        );
      } catch {
        resolve('unknown (no answer)');
      }
    };
    const timer = setTimeout(done, 1000);
    socket.setEncoding('utf8');
    socket.on('data', (data) => (text += data));
    socket.on('error', done);
    socket.on('close', done);
  });
}

/** True when a process holds the slot. No answer in time also counts as held. */
function isHeld(space, slot) {
  return new Promise((resolve) => {
    const socket = connect(address(space, slot));
    const done = (held) => {
      clearTimeout(timer);
      socket.destroy();
      resolve(held);
    };
    const timer = setTimeout(done, 1000, true);
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

/**
 * Waits for a free slot and takes it. The process holds it until it ends. Resolves to a function
 * that frees it sooner. A machine that cannot make a slot runs with no limit, and says so.
 *
 * While `crowded()` is true, only one heavy gate starts: a run waits until no slot is held, and
 * then takes slot 1. So a running gate keeps its memory, and one run can always start.
 */
export async function takeSlot(
  command,
  {
    setting = process.env.OT_GATE_SLOTS,
    space: spaceSetting = process.env.OT_GATE_SLOT_SPACE,
    log = console.log,
    poll = POLL_MS,
    crowded = () => false,
  } = {},
) {
  const limit = limitFrom(setting, log);
  const space = spaceFrom(spaceSetting, log);
  const started = Date.now();
  let printed = 0;
  while (limit > 0) {
    const holder = {
      pid: process.pid,
      command: command.slice(0, 200),
      folder: process.cwd(),
      since: new Date().toISOString(),
    };
    const busy = [];
    let failure;
    const low = crowded();
    if (low) {
      // Slot 1 is not probed: listen() below says if it is held.
      for (let slot = 2; slot <= limit; slot++) {
        if (await isHeld(space, slot)) busy.push(slot);
      }
    }
    // Only slot 1 while memory is low, so two waiting runs cannot both start.
    const open = !low ? limit : busy.length === 0 ? 1 : 0;
    for (let slot = 1; slot <= open; slot++) {
      const { server, error } = await listen(space, slot, holder);
      if (server) {
        const waited = Math.round((Date.now() - started) / 1000);
        if (printed) log(`gate: got heavy gate slot ${slot} after ${waited} s.`);
        return () => new Promise((resolve) => server.close(resolve));
      }
      if (error === 'EADDRINUSE') busy.push(slot);
      else failure = error;
    }
    if (busy.length === 0) {
      log(`gate: cannot make a heavy gate slot (${failure}). This run has no limit.`);
      break;
    }
    if (Date.now() - printed >= REPORT_MS) {
      printed = Date.now();
      const holders = await Promise.all(busy.map((slot) => ask(space, slot)));
      const reason = low
        ? 'gate: waits, because memory is low and another heavy gate runs.'
        : `gate: waits for 1 of ${limit} heavy gate slots.`;
      log(
        `${reason} Held by:\n` +
          holders.map((text, i) => `  slot ${busy[i]}: ${text}`).join('\n'),
      );
    }
    await new Promise((resolve) => setTimeout(resolve, poll));
  }
  return async () => {};
}
