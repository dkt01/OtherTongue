// Limits the heavy gates that run at the same time on one machine, across all sessions and
// worktrees (docs/building.md, "Heavy gate slots"). scripts/gate.mjs uses it.
//
// A slot is a name that only one process can listen on: a named pipe on Windows, a port of
// 127.0.0.1 elsewhere. The operating system frees it when the holder ends, also when the holder
// is killed. So no file is left behind, and no process id is checked. A holder answers each
// connection with who it is.
//
// A run first takes a free slot, then asks the other holders. While a wait applies (takeSlot),
// it gives the slot back and waits if an earlier holder is in its way. A holder that runs is
// always earlier. Holders that do not run yet are in the order of the time when each one took
// its slot, and then of the slot number. So of two runs that start at the same time, one waits.
import { connect, createServer } from 'node:net';

const DEFAULT_LIMIT = 3;
// The port of slot 1 is the next one. On Windows the number is only a part of the pipe name.
// Above the random OT_E2E_PORT values that agents pick (20000 to 30000), and below the ports that Linux, macOS
// and Windows give to other programs.
const DEFAULT_SPACE = 31_300;
const MAX_SPACE = 65_535 - 99; // the port of the last possible slot is still a port
const POLL_MS = 2000;
const REPORT_MS = 60_000; // print the holders again after this time
const RECHECK_MS = 10; // ask again about a holder that does not run yet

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

export function address(space, slot) {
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
      // The place in the order of the holders.
      holder.since = new Date().toISOString();
      // The slot must not keep the process alive after its command ends.
      server.unref();
      resolve({ server });
    });
  });
}

/**
 * Asks the holder of a slot who it is. null: no process holds the slot. An empty object: the
 * slot is held, but no answer came in time.
 */
function ask(space, slot) {
  return new Promise((resolve) => {
    let text = '';
    let held = false;
    const socket = connect(address(space, slot));
    const done = () => {
      clearTimeout(timer);
      socket.destroy();
      try {
        const { pid, command, folder, since, running } = JSON.parse(text);
        resolve({ pid, command, folder, since, running });
      } catch {
        resolve(held ? {} : null);
      }
    };
    const timer = setTimeout(() => {
      held = true;
      done();
    }, 1000);
    socket.setEncoding('utf8');
    socket.once('connect', () => (held = true));
    socket.on('data', (data) => (text += data));
    socket.on('error', done);
    socket.on('close', done);
  });
}

/** The answer of a holder as text. */
function describe({ pid, command, folder, since }) {
  if (pid === undefined) return 'unknown (no answer)';
  // Without control characters: the text goes to a terminal.
  const clean = (value) => String(value).replace(/\p{Cc}/gu, ' ');
  return `pid ${clean(pid)}, since ${clean(since)}, "${clean(command)}" in ${clean(folder)}`;
}

/** The holders of these slots. A free slot is left out. */
async function holdersOf(space, slots) {
  const found = await Promise.all(
    slots.map(async (slot) => ({ slot, holder: await ask(space, slot) })),
  );
  return found.filter(({ holder }) => holder);
}

/**
 * The holders for which the holder of slot `own` must give its slot back. None: it can run.
 *
 * Only a holder with `running: false` does not run yet. A holder with no `running` value gave no
 * answer in time, or has the code of an older branch, so it counts as one that runs. A holder
 * with no answer does not count as started a short time ago.
 *
 * The answer is not "none" while another holder does not run yet: that one can have asked before
 * this slot was taken. So this asks again until that holder runs or gives its slot back.
 */
async function inTheWayOf(space, limit, own, since, crowded, settle) {
  const others = Array.from({ length: limit }, (_, i) => i + 1).filter((slot) => slot !== own);
  for (;;) {
    const holders = await holdersOf(space, others);
    const earlier = holders.filter(
      ({ slot, holder }) =>
        holder.running !== false ||
        !holder.since ||
        holder.since < since ||
        (holder.since === since && slot < own),
    );
    const isRecent = earlier.some((e) => Date.now() - Date.parse(e.holder.since) < settle);
    if (earlier.length > 0 && (crowded || isRecent)) return earlier;
    if (!holders.some(({ holder }) => holder.running === false)) return [];
    await new Promise((resolve) => setTimeout(resolve, RECHECK_MS));
  }
}

/**
 * Waits for a free slot and takes it. The process holds it until it ends. Resolves to a function
 * that frees it sooner. A machine that cannot make a slot runs with no limit, and says so.
 *
 * A run also waits while an earlier gate holds a slot and one of these is true:
 * - `crowded()` is true. So a running gate keeps its memory, and one run can always start.
 * - That gate took its slot less than `settle` ms ago. Its memory use does not show yet.
 */
export async function takeSlot(
  command,
  {
    setting = process.env.OT_GATE_SLOTS,
    space: spaceSetting = process.env.OT_GATE_SLOT_SPACE,
    log = console.log,
    poll = POLL_MS,
    crowded = () => false,
    settle = 0,
  } = {},
) {
  const limit = limitFrom(setting, log);
  const space = spaceFrom(spaceSetting, log);
  const started = Date.now();
  const waited = () => Math.round((Date.now() - started) / 1000);
  let printed = 0;
  while (limit > 0) {
    const holder = {
      pid: process.pid,
      command: command.slice(0, 200),
      folder: process.cwd(),
      since: '', // listen() sets it
      running: false, // true when this run keeps the slot
    };
    const busy = [];
    let taken;
    let failure;
    for (let slot = 1; slot <= limit && !taken; slot++) {
      const { server, error } = await listen(space, slot, holder);
      if (server) taken = { server, slot };
      else if (error === 'EADDRINUSE') busy.push(slot);
      else failure = error;
    }
    let inTheWay = [];
    let reason;
    if (taken) {
      const isCrowded = crowded();
      if (isCrowded || settle > 0) {
        inTheWay = await inTheWayOf(space, limit, taken.slot, holder.since, isCrowded, settle);
      }
      if (inTheWay.length === 0) {
        holder.running = true;
        if (printed) {
          log(
            `gate: got heavy gate slot ${taken.slot} after ${waited()} s. The command starts now.`,
          );
        }
        return () => new Promise((resolve) => taken.server.close(resolve));
      }
      // Not awaited: with a connection still open, the process could end during the wait.
      taken.server.close();
      reason = isCrowded
        ? 'gate: waits, because memory is low and another heavy gate runs.'
        : `gate: waits, because another heavy gate started less than ${Math.ceil(settle / 1000)} s ago.`;
    } else if (busy.length === 0) {
      log(`gate: cannot make a heavy gate slot (${failure}). This run has no limit.`);
      break;
    }
    if (Date.now() - printed >= REPORT_MS) {
      printed = Date.now();
      const holders = taken ? inTheWay : await holdersOf(space, busy);
      log(
        `${reason ?? `gate: waits for 1 of ${limit} heavy gate slots.`} ` +
          `This run has waited ${waited()} s so far. Held by:\n` +
          holders.map((e) => `  slot ${e.slot}: ${describe(e.holder)}`).join('\n'),
      );
    }
    await new Promise((resolve) => setTimeout(resolve, poll));
  }
  return async () => {};
}
