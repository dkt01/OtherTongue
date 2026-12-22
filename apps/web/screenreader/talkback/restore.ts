// Puts the phone settings back after a run that stopped in the middle (device.ts).
import { existsSync } from 'node:fs';
import { restore, STATE_FILE } from './device.ts';

const pending = existsSync(STATE_FILE);
await restore();
console.log(pending ? 'The phone settings are restored.' : 'There is nothing to restore.');
