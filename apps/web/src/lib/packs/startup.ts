/**
 * The pack work of app start, shared by `main.ts` and the home screen. The pack code and Dexie load
 * on demand.
 */
import { PACK_ID } from './id';

let ready: Promise<typeof import('./packs')> | undefined;
let update: Promise<boolean> | undefined;

/**
 * The pack code, after the recovery and clean-up of app start. They are skipped if another tab
 * holds the pack lock. A failed try is tried again.
 */
export function packsReady() {
  ready ??= import('./packs')
    .then(async (packs) => {
      await packs.initializePacks();
      return packs;
    })
    .catch((error: unknown) => {
      ready = undefined;
      throw error;
    });
  return ready;
}

/**
 * Installs the latest pack. True if the install changed the pack: a new version, or the items of
 * the installed version again (ADR-0002, "Content packs", rule 14). A failure leaves the installed
 * pack active and gives false. Later calls share the first try; `again` starts a new one.
 */
export function updatePack({ again = false } = {}): Promise<boolean> {
  if (!update || again) {
    update = packsReady()
      .then((packs) => packs.installLatestPack(PACK_ID))
      .then(
        (result) => result === 'installed',
        (error: unknown) => {
          console.warn('content packs: update failed', error);
          return false;
        },
      );
  }
  return update;
}

/** The rows of the installed pack, or undefined if none is installed. */
export const readCourseRows = async () => (await packsReady()).readActivePack(PACK_ID);
