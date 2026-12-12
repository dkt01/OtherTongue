/** The sign-in routes (docs/specs/auth.md section 5), with one result shape for every failure. */
import { currentSession, login, logout, signup, type SessionInfo } from '../api/client';
import type { SignupRequest } from '../api/client';
import { UpdateNeededError } from '../pwa/update-needed.svelte';

/** A request that takes longer counts as "no connection", so no button waits for ever. */
const TIMEOUT_MS = 20_000;

export interface Failure {
  /** The API code (section 8), or `network`, or `unknown`. */
  code: string;
  /** Seconds, from `Retry-After`. */
  retryAfter?: number;
}

export type Result<T> = { ok: true; value: T } | { ok: false; failure: Failure };

export const failed = (code: string): Result<never> => ({ ok: false, failure: { code } });

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The user ID names a database, so a body of another shape never signs a person in. */
function sessionInfo(data: unknown): SessionInfo | null {
  const info = data as Partial<SessionInfo> | null | undefined;
  return typeof info?.user_id === 'string' &&
    UUID.test(info.user_id) &&
    typeof info.username === 'string'
    ? (info as SessionInfo)
    : null;
}

interface Answer {
  data?: unknown;
  error?: unknown;
  response?: Response;
}

async function call<T>(
  send: (signal: AbortSignal) => PromiseLike<Answer>,
  read: (data: unknown) => T | null,
): Promise<Result<T>> {
  const { data, error, response } = await send(AbortSignal.timeout(TIMEOUT_MS));
  if (!response) return failed(error instanceof UpdateNeededError ? 'update_required' : 'network');
  if (!response.ok) {
    const code = (error as { error?: unknown } | undefined)?.error;
    const retryAfter = Number(response.headers.get('Retry-After')) || undefined;
    return {
      ok: false,
      failure: { code: typeof code === 'string' ? code : 'unknown', retryAfter },
    };
  }
  const value = read(data);
  return value === null ? failed('unknown') : { ok: true, value };
}

export const authApi = {
  session: () => call((signal) => currentSession({ signal }), sessionInfo),
  login: (username: string, password: string) =>
    call((signal) => login({ body: { username, password }, signal }), sessionInfo),
  /** The new account is not signed in until `session` says so (bead OtherTongue-uei.44). */
  signup: (body: SignupRequest) =>
    call(
      (signal) => signup({ body, signal }),
      () => true,
    ),
  logout: () =>
    call(
      (signal) => logout({ body: {}, signal }),
      () => true,
    ),
};

export type AuthApi = typeof authApi;
