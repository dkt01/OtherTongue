/**
 * Only the `--mode e2e` build loads this (main.ts). Tests with the stub API have no server to
 * sign in to, so they name a signed-in user in `localStorage` (e2e/lib/signed-in.ts).
 */
import { readDevice, writeDevice } from './device';
import { saveUsername } from './user-data';

export async function seedE2eUser(): Promise<void> {
  const raw = localStorage.getItem('otE2eUser');
  if (!raw || (await readDevice()).userId !== null) return;
  const { userId, username } = JSON.parse(raw) as { userId: string; username: string };
  await saveUsername(userId, username);
  await writeDevice({ userId });
}
