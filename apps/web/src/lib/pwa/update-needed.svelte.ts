/**
 * "Update needed" (ADR-0015 section 5). The server refuses a build that is too old with
 * `400 {"error": "update_required"}`. The app then:
 *
 * 1. stops sync: `guardedFetch` sends no more request to the server until a new build runs,
 * 2. keeps the outbox and all local data, and does not sign the user out. This module touches
 *    neither: it only holds a flag in memory,
 * 3. shows "Update needed" (UpdateNeededNotice.svelte), which offers the new build.
 *
 * The flag is in memory on purpose. A new build starts with no flag. An old build that starts
 * again gets the refusal again at its first request, and the flag comes back.
 *
 * Every request to the server goes through `guardedFetch`. The API client takes it as its `fetch`
 * option (docs/building.md, "API client"). The check is the same on every path, also the auth
 * paths.
 */

/** True if the response is the refusal of ADR-0015 section 4, rule 7. */
export async function isUpdateRequired(response: Response): Promise<boolean> {
  if (response.status !== 400) return false;
  try {
    const body: unknown = await response.clone().json();
    return (
      typeof body === 'object' &&
      body !== null &&
      (body as { error?: unknown }).error === 'update_required'
    );
  } catch {
    // Not JSON: another 400, for example from a proxy. The app acts on the code, not the status.
    return false;
  }
}

/** A request that `guardedFetch` did not send, because the server refused this build before. */
export class UpdateNeededError extends Error {
  constructor() {
    super('update_required: this version of the app is too old to talk to the server');
    this.name = 'UpdateNeededError';
  }
}

export function createUpdateNeeded() {
  let active = $state(false);

  /** A fetch that stops after a refusal. `base` is the real fetch. */
  function guard(base: typeof fetch = (...args) => fetch(...args)): typeof fetch {
    return async (input, init) => {
      // No retry until a new build runs.
      if (active) throw new UpdateNeededError();
      const response = await base(input, init);
      if (await isUpdateRequired(response)) active = true;
      return response;
    };
  }

  return {
    /** True from the first refusal until the page loads again. Sync must not start while true. */
    get active() {
      return active;
    },
    guard,
    /** Turns the flag off. Only tests call it: the app clears the flag by loading the page. */
    reset() {
      active = false;
    },
  };
}

export type UpdateNeeded = ReturnType<typeof createUpdateNeeded>;

export const updateNeeded = createUpdateNeeded();

/** The fetch for every request to the server. */
export const guardedFetch = updateNeeded.guard();
