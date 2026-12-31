// Says if this machine has too little free disk or memory for a heavy gate
// (docs/building.md, "Room for the gates"). scripts/gate.mjs and scripts/local-gates.mjs use it.
// It stops no gate and removes no file. gate-slots.mjs uses `crowded` and `settle` to delay the
// start of one.
import { statfsSync } from 'node:fs';
import { freemem } from 'node:os';

const GB = 1024 ** 3;
// One worktree with the Rust and web gates takes about 5 GB, and Docker images take more.
export const MIN_DISK_GB = 10;
export const MIN_MEMORY_GB = 4;
// A heavy gate starts beside another one only with this much free memory: MIN_MEMORY_GB stays
// free, and the same again is for the gate that starts. An estimate, not a measurement.
export const SHARE_MEMORY_GB = 8;
// The memory use of a gate that just started does not show yet. So no heavy gate starts beside
// it for this time. An estimate, not a measurement.
export const SETTLE_MS = 60_000;

export function freeDisk(folder) {
  const { bavail, bsize } = statfsSync(folder);
  return bavail * bsize;
}

const gb = (bytes) => (bytes / GB).toFixed(1);

/**
 * The warnings for the drive of `folder` and for the memory. `disk` and `memory` are true when
 * that one is low. `crowded` is true when the memory is too low for one more heavy gate beside a
 * running one (SHARE_MEMORY_GB). `settle` is SETTLE_MS, or 0 with no memory check.
 * `OT_GATE_ROOM=off` turns the check off. A value that cannot be read is not low.
 * macOS has no memory check: os.freemem() counts only the free pages there.
 */
export function room(
  folder,
  {
    setting = process.env.OT_GATE_ROOM,
    disk = freeDisk,
    memory = freemem,
    platform = process.platform,
  } = {},
) {
  const found = { disk: false, memory: false, crowded: false, settle: 0, warnings: [] };
  if (setting === 'off') return found;
  const read = (value) => {
    try {
      return value();
    } catch {
      return Infinity;
    }
  };
  const space = read(() => disk(folder));
  if (space < MIN_DISK_GB * GB) {
    found.disk = true;
    found.warnings.push(
      `gate: WARNING: ${gb(space)} GB of disk is free, less than ${MIN_DISK_GB} GB. ` +
        'A build can fail with "no space". See docs/building.md, "Room for the gates".',
    );
  }
  const ram = platform === 'darwin' ? Infinity : read(memory);
  found.crowded = ram < SHARE_MEMORY_GB * GB;
  if (platform !== 'darwin') found.settle = SETTLE_MS;
  if (ram < MIN_MEMORY_GB * GB) {
    found.memory = true;
    found.warnings.push(
      `gate: WARNING: ${gb(ram)} GB of memory is free, less than ${MIN_MEMORY_GB} GB. ` +
        'The system can stop a run. See docs/building.md, "Room for the gates".',
    );
  }
  return found;
}
