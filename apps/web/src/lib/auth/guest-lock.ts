/**
 * The one lock of all tabs for the changes that make or delete the database of a guest
 * (docs/specs/guest-mode.md section 3, "One at a time"). Do not take it again inside `work`: it
 * then never ends.
 */
export const GUEST_LOCK = 'ot-guest';

/** For a browser with no Web Locks: one at a time in this tab. */
let queue: Promise<unknown> = Promise.resolve();

export function withGuestLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (locks) return locks.request(GUEST_LOCK, work) as Promise<T>;
  const done = queue.then(work);
  queue = done.catch(() => undefined);
  return done;
}
