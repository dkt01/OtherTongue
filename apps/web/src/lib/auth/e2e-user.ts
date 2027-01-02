/**
 * Only the `--mode e2e` build loads this (main.ts). Tests with the stub API have no server to
 * sign in to, so they name a signed-in user in `localStorage` (e2e/lib/signed-in.ts).
 *
 * The app signs that user in one time only, so a signed-out state stays after a reload. A test can
 * write the same value again at each load (e2e/lib/real-api.ts): the mark in `otE2eSeeded` then
 * stops a second sign-in.
 */
import { readDevice, writeDevice } from './device';
import { saveUsername } from './user-data';

export async function seedE2eUser(): Promise<void> {
  const raw = localStorage.getItem('otE2eUser');
  if (!raw || raw === localStorage.getItem('otE2eSeeded')) return;
  // A device with a user already has its sign-in: mark the value also then.
  if ((await readDevice()).userId === null) {
    const { userId, username } = JSON.parse(raw) as { userId: string; username: string };
    await saveUsername(userId, username);
    await writeDevice({ userId });
  }
  localStorage.setItem('otE2eSeeded', raw);
}
