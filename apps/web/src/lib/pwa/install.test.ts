import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openUserDb } from '../events/db';
import { PERSIST_KEY, requestPersistenceIfNeeded } from '../events/persist';
import {
  installKind,
  markPromptShown,
  promptDue,
  storageWords,
  wasPromptShown,
  type InstallEnv,
} from './install';

const chrome: InstallEnv = {
  userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile',
  platform: 'Linux armv8l',
  maxTouchPoints: 5,
  installed: false,
  hasEvent: true,
};
const iphone: InstallEnv = {
  ...chrome,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1',
  platform: 'iPhone',
  hasEvent: false,
};

describe('installKind', () => {
  it('shows the button when the browser sent the event', () => {
    expect(installKind(chrome)).toBe('button');
  });
  it('uses the Share steps on iPhone and iPad, also an iPad that says it is a Mac', () => {
    expect(installKind(iphone)).toBe('ios');
    expect(installKind({ ...iphone, userAgent: 'Macintosh Safari', platform: 'MacIntel' })).toBe(
      'ios',
    );
  });
  it('gives menu words to a Mac with a mouse and to a browser with no event', () => {
    const mac = {
      ...iphone,
      userAgent: 'Macintosh Safari',
      platform: 'MacIntel',
      maxTouchPoints: 0,
    };
    expect(installKind(mac)).toBe('menu');
    expect(installKind({ ...chrome, hasEvent: false })).toBe('menu');
  });
  it('knows an installed app', () => {
    expect(installKind({ ...chrome, installed: true })).toBe('installed');
  });
});

describe('promptDue', () => {
  const base = { online: true, alreadyShown: false, blocked: false };
  it('shows on the platforms that have an install path', () => {
    expect(promptDue({ ...base, kind: 'button' })).toBe(true);
    expect(promptDue({ ...base, kind: 'ios' })).toBe(true);
  });
  it('never shows with no install path, installed, offline or after a first show', () => {
    expect(promptDue({ ...base, kind: 'menu' })).toBe(false);
    expect(promptDue({ ...base, kind: 'installed' })).toBe(false);
    expect(promptDue({ ...base, kind: 'button', online: false })).toBe(false);
    expect(promptDue({ ...base, kind: 'ios', alreadyShown: true })).toBe(false);
  });
  it('waits while sign-in or an update is needed', () => {
    expect(promptDue({ ...base, kind: 'ios', blocked: true })).toBe(false);
  });
});

describe('the shown mark', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
  });
  it('is remembered on the device', async () => {
    const db = await openUserDb('00000000-0000-4000-8000-000000000001');
    expect(await wasPromptShown(db)).toBe(false);
    await markPromptShown(db);
    expect(await wasPromptShown(db)).toBe(true);
    db.close();
  });
  it('lets the installed start overwrite a refusal from a tab', async () => {
    const db = await openUserDb('00000000-0000-4000-8000-000000000002');
    await db.kv.put({
      key: PERSIST_KEY,
      value: { result: 'denied', installed: false, at: '2026-12-01T00:00:00.000Z' },
    });
    // jsdom has no matchMedia: say that the app is installed, and that persist() agrees.
    stubInstalled({ installed: true, persisted: true });
    await requestPersistenceIfNeeded(db);
    const row = (await db.kv.get(PERSIST_KEY))?.value as { result: string; installed: boolean };
    expect(row).toMatchObject({ result: 'granted', installed: true });
    db.close();
  });
});

function stubInstalled({ installed, persisted }: { installed: boolean; persisted: boolean }) {
  vi.stubGlobal('matchMedia', () => ({ matches: installed }));
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, { storage: { value: { persist: async () => persisted } } }),
  );
}

describe('storageWords', () => {
  it('has words for each result', () => {
    expect(storageWords('granted')).toMatch(/agreed/);
    expect(storageWords('denied')).toMatch(/did not agree/);
    expect(storageWords('unsupported')).toMatch(/cannot promise/);
    expect(storageWords(undefined)).toMatch(/cannot promise/);
  });
});
