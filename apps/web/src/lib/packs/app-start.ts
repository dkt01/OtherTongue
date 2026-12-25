/**
 * When the app start installs or updates the content pack (docs/building.md, "Content pack at app
 * start").
 */
import { databaseExists } from '../db/exists';
import { CONTENT_DB } from '../db/names';
import { updatePack } from './startup';

/** The first of these says that the person uses the page: a tap, a key or text entry. */
const FIRST_ACTIONS = ['pointerdown', 'keydown', 'input'] as const;

/**
 * A device with `ot-content` updates its pack at once. A device with none, which is a first visit,
 * has no pack to update or recover. The install is heavy work for a slow phone, so it waits for the
 * first action of the person. A screen that needs the pack calls `updatePack` itself.
 */
export async function updatePackAtStart(target: EventTarget = window): Promise<void> {
  if (await databaseExists(CONTENT_DB)) {
    void updatePack();
    return;
  }
  const listening = new AbortController();
  const start = () => {
    listening.abort();
    void updatePack();
  };
  for (const type of FIRST_ACTIONS)
    target.addEventListener(type, start, { capture: true, signal: listening.signal });
}
