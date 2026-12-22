// Puts the phone settings back after a run that stopped in the middle (device.ts).
import { existsSync } from 'node:fs';
import { restore, stateFile } from './device.ts';

const pending = existsSync(stateFile());
await restore();
console.log(
  pending ? 'The phone settings are restored.' : 'There is nothing to restore for this phone.',
);
