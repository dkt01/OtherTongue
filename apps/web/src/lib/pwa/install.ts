/**
 * The install prompt (design/OtherTongue-6l7.36, option C, "Install prompt"). Plain logic: what
 * the browser can do, and whether the prompt shows at this lesson end.
 */
import type { UserDb } from '../events/db';

/**
 * `kv` key: the prompt showed on this device. It never syncs, because installing is per device.
 * The mark is in the database of the signed-in user, so it is per user on this device.
 */
export const INSTALL_SHOWN_KEY = 'installPromptShown';

/** What the browser sends before it can show its install dialog. Not in the DOM types. */
export interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * - `button`: the browser gave an install event (Android, desktop Chrome and Edge).
 * - `ios`: iPhone and iPad, with the Share menu steps.
 * - `menu`: no install button. Help and Settings give the menu words. Safari on a Mac, Firefox,
 *   a browser inside another app and a browser with no install support are here.
 * - `installed`: the app runs as an installed app.
 */
export type InstallKind = 'button' | 'ios' | 'menu' | 'installed';

export interface InstallEnv {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  installed: boolean;
  /** The app holds a `beforeinstallprompt` event. */
  hasEvent: boolean;
}

/** iPhone, iPad, and an iPad that says it is a Mac. */
export function isIos({ userAgent, platform, maxTouchPoints }: InstallEnv): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
}

export function installKind(env: InstallEnv): InstallKind {
  if (env.installed) return 'installed';
  if (isIos(env)) return 'ios';
  return env.hasEvent ? 'button' : 'menu';
}

export interface PromptFacts {
  kind: InstallKind;
  online: boolean;
  /** The kv record of an earlier prompt exists. */
  alreadyShown: boolean;
  /** Sign-in or an update is needed first: the box would not help now. It waits. */
  blocked: boolean;
}

/**
 * True when the automatic prompt shows at this lesson end. Offline, with no install button on
 * a browser that is not iOS, or after an earlier prompt, it does not. It then waits for a later
 * lesson end, or the learner finds the steps in Help or Settings.
 */
export function promptDue({ kind, online, alreadyShown, blocked }: PromptFacts): boolean {
  return !alreadyShown && !blocked && online && (kind === 'button' || kind === 'ios');
}

export async function wasPromptShown(db: UserDb): Promise<boolean> {
  return (await db.kv.get(INSTALL_SHOWN_KEY)) !== undefined;
}

/** "Shown once": saves the mark on this device at the decision, so any answer counts. */
export async function markPromptShown(db: UserDb, now = new Date()): Promise<void> {
  await db.kv.put({ key: INSTALL_SHOWN_KEY, value: { at: now.toISOString() } });
}

/** The words under "Installed" in Settings, from the `persist()` result. */
export function storageWords(result: 'granted' | 'denied' | 'unsupported' | undefined): string {
  switch (result) {
    case 'granted':
      return 'The browser agreed to keep this app’s data. If you clear the app’s data, your progress on this device is deleted.';
    case 'denied':
      return 'The browser did not agree to keep this app’s data, so it can delete it, for example when space is low. Progress that synced is saved in your account.';
    default:
      return 'This browser cannot promise to keep app data. Progress that synced is saved in your account.';
  }
}
