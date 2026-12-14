/**
 * The check of one mailed verification link (docs/specs/auth.md section 5.9). The app keeps it, so
 * that the token is sent once: a second look at the page shows the same answer. The token is in
 * memory only.
 */
import { authApi, type Failure, type Result } from './api';

export type VerifyState =
  { kind: 'ready' } | { kind: 'sending' } | { kind: 'done' } | { kind: 'failed'; failure: Failure };

/** After these, this page cannot do better: a new version needs a new load, without the token. */
const FINAL = ['invalid_token', 'update_required'];

/** True if the same token can still work, so the page offers another try. */
export const canRetry = (state: VerifyState) =>
  state.kind === 'failed' && !FINAL.includes(state.failure.code);

export function createVerification(
  token: string,
  onverified: () => void,
  send: (token: string) => Promise<Result<true>> = authApi.verifyEmail,
) {
  let state = $state.raw<VerifyState>({ kind: 'ready' });

  return {
    get state() {
      return state;
    },
    /** Sends the token. It does nothing while a request runs, and after a final answer. */
    async run(): Promise<void> {
      if (state.kind !== 'ready' && !canRetry(state)) return;
      state = { kind: 'sending' };
      const result = await send(token);
      state = result.ok ? { kind: 'done' } : { kind: 'failed', failure: result.failure };
      if (result.ok) onverified();
    },
  };
}

export type Verification = ReturnType<typeof createVerification>;
