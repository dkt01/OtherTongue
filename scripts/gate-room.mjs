// Says if this machine has too little free disk or memory for a heavy gate
// (docs/building.md, "Room for the gates"). scripts/gate.mjs and scripts/local-gates.mjs use it.
// It only warns: it stops no gate and removes no file.
import { statfsSync } from 'node:fs';
import { freemem } from 'node:os';

const GB = 1024 ** 3;
// One worktree with the Rust and web gates takes about 5 GB, and Docker images take more.
export const MIN_DISK_GB = 10;
export const MIN_MEMORY_GB = 4;

export function freeDisk(folder) {
  const { bavail, bsize } = statfsSync(folder);
  return bavail * bsize;
}

const gb = (bytes) => (bytes / GB).toFixed(1);

/**
 * The warnings for the drive of `folder` and for the memory. `disk` and `memory` are true when
 * that one is low. `OT_GATE_ROOM=off` turns the check off. A value that cannot be read is not low.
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
  const found = { disk: false, memory: false, warnings: [] };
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
  if (ram < MIN_MEMORY_GB * GB) {
    found.memory = true;
    found.warnings.push(
      `gate: WARNING: ${gb(ram)} GB of memory is free, less than ${MIN_MEMORY_GB} GB. ` +
        'The system can stop a run. See docs/building.md, "Room for the gates".',
    );
  }
  return found;
}
