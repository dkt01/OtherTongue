// The phone settings that the TalkBack tests change, and how to put them back.
//
// Before the first change, `setUp` writes the old values to a file in the home folder, one file for
// each phone. `restore` reads that file, so a run that stopped in the middle can be restored later:
//   npm run sr:talkback:restore -w apps/web
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { adb, shell, sleep, topActivity } from './adb.ts';
import { screen, scrollTo, tap } from './ui.ts';

const PACKAGE = 'com.google.android.marvin.talkback';
const SERVICE = `${PACKAGE}/${PACKAGE}.TalkBackService`;
const PREFERENCES = `${PACKAGE}/com.android.talkback.TalkBackPreferencesActivity`;
const NOTIFY = 'android.permission.POST_NOTIFICATIONS';
/** TalkBack writes what it says to logcat only at this level. */
const VERBOSE = 'VERBOSE';

/** The state file of the connected phone. The name holds a hash of the serial, not the serial. */
export function stateFile(): string {
  const phone = createHash('sha256').update(adb('get-serialno').trim()).digest('hex').slice(0, 16);
  return join(homedir(), '.othertongue', `talkback-restore-${phone}.json`);
}

/** True from the moment that this run saved the settings until it put them back. */
export let settingsSaved = false;

interface State {
  /** The list of the services that were on, or `null` for none. */
  services: string | null;
  accessibility: string | null;
  /** `null` until the level changed. */
  logLevel: string | null;
  /** True if `setUp` marked the notification permission, so that TalkBack does not ask for it. */
  markedPermission: boolean;
}

const read = (key: string) => {
  const value = shell('settings', 'get', 'secure', key);
  return value === 'null' || value === '' ? null : value;
};
const write = (key: string, value: string | null) => {
  if (value === null) shell('settings', 'delete', 'secure', key);
  else shell('settings', 'put', 'secure', key, value);
};
function save(state: State) {
  const file = stateFile();
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
  settingsSaved = true;
}

function checkDevice() {
  if (!/mWakefulness=Awake/.test(shell('dumpsys', 'power'))) {
    throw new Error('The screen of the phone is off. Wake and unlock the phone.');
  }
  if (/isKeyguardShowing=true|mDreamingLockscreen=true/.test(shell('dumpsys', 'window'))) {
    throw new Error('The phone is locked. Unlock it by hand.');
  }
  if (!shell('pm', 'list', 'packages', PACKAGE).includes(PACKAGE)) {
    throw new Error('TalkBack is not installed on the phone.');
  }
}

/** Sets TalkBack's "Log output level" (Advanced settings, Developer settings). */
async function setLogLevel(level: string, before: (old: string) => void): Promise<void> {
  shell('am', 'start', '--activity-clear-task', '-n', PREFERENCES);
  await sleep(1500);
  for (const item of ['Advanced settings', 'Developer settings']) {
    tap(await scrollTo(item));
    await sleep(1500);
  }
  let title = await scrollTo('Log output level');
  // The current value is the line below the title. It can be below the screen edge.
  const below = () => screen().find((node) => /^[A-Z]{4,7}$/.test(node.text) && node.y > title.y);
  let value = below();
  if (!value) {
    shell('input', 'swipe', String(title.x), String(title.y), String(title.x), '600', '600');
    await sleep(800);
    title = await scrollTo('Log output level');
    value = below();
  }
  if (!value) throw new Error('The log output level of TalkBack is not on the screen.');
  before(value.text);
  if (value.text !== level) {
    tap(title);
    await sleep(1000);
    tap(await scrollTo(level));
    await sleep(1000);
    const confirm = screen().find((node) => node.text === 'Yes, enable verbose logging');
    if (confirm) tap(confirm);
  }
  shell('input', 'keyevent', 'KEYCODE_HOME');
}

export async function setUp(): Promise<void> {
  if (existsSync(stateFile())) await restore();
  checkDevice();
  const state: State = {
    services: read('enabled_accessibility_services'),
    accessibility: read('accessibility_enabled'),
    logLevel: null,
    markedPermission: false,
  };
  save(state);
  // The settings screens need TalkBack off (ui.ts).
  talkBackOff();
  // TalkBack asks for this permission over its own screens. "User fixed" stops the question.
  const permission = new RegExp(`${NOTIFY}: granted=(\\w+), flags=\\[([^\\]]*)\\]`).exec(
    shell('dumpsys', 'package', PACKAGE),
  );
  if (permission?.[1] === 'false' && !/USER_(SET|FIXED)/.test(permission[2]!)) {
    state.markedPermission = true;
    save(state);
    shell('pm', 'set-permission-flags', PACKAGE, NOTIFY, 'user-set', 'user-fixed');
  }
  await setLogLevel(VERBOSE, (old) => {
    state.logLevel = old;
    save(state);
  });
}

export async function talkBackOn(): Promise<void> {
  const others = read('enabled_accessibility_services');
  if (!others?.includes(SERVICE)) {
    write('enabled_accessibility_services', others ? `${others}:${SERVICE}` : SERVICE);
  }
  write('accessibility_enabled', '1');
  await sleep(4000);
  // A first start shows the tutorial over the app.
  if (topActivity().includes('TrainingActivity')) {
    shell('input', 'keyevent', 'KEYCODE_BACK');
    await sleep(1000);
  }
}

/** Turns TalkBack off and leaves other accessibility services as they are. */
export function talkBackOff(): void {
  const services = read('enabled_accessibility_services')?.split(':') ?? [];
  if (!services.includes(SERVICE)) return;
  write('enabled_accessibility_services', services.filter((s) => s !== SERVICE).join(':') || null);
}

export async function restore(): Promise<void> {
  const file = stateFile();
  if (!existsSync(file)) return;
  const state = JSON.parse(readFileSync(file, 'utf8')) as State;
  talkBackOff();
  try {
    if (state.logLevel && state.logLevel !== VERBOSE) {
      // The level changes on a screen of TalkBack, so the phone must be awake and unlocked.
      checkDevice();
      await setLogLevel(state.logLevel, () => {});
    }
  } finally {
    // These need no screen. If the log level failed, the file stays for the next restore.
    write('enabled_accessibility_services', state.services);
    write('accessibility_enabled', state.accessibility);
    if (state.markedPermission) {
      shell('pm', 'clear-permission-flags', PACKAGE, NOTIFY, 'user-set', 'user-fixed');
    }
    // Verbose lines can hold text of other apps. Do not leave them in the log buffer.
    adb('logcat', '-c');
  }
  rmSync(file);
  settingsSaved = false;
}
