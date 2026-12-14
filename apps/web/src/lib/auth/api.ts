/** The sign-in routes (docs/specs/auth.md section 5), with one result shape for every failure. */
import {
  confirmReset,
  currentSession,
  login,
  logout,
  recover,
  renewRecoveryCodes,
  requestReset,
  setEmail,
  signup,
  verifyEmail,
  type EmailRequest,
  type RecoverRequest,
  type ResetConfirmRequest,
  type ResetRequest,
  type SessionInfo,
  type SignupRequest,
  type SignupResponse,
} from '../api/client';
import { UpdateNeededError } from '../pwa/update-needed.svelte';

/** A request that takes longer counts as "no connection", so no button waits for ever. */
export const TIMEOUT_MS = 20_000;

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

/** The codes of a body. Empty if it has none: the account or the new set exists all the same. */
function recoveryCodes(data: unknown): string[] {
  const codes: unknown = (data as Partial<SignupResponse> | null | undefined)?.recovery_codes;
  return Array.isArray(codes) && codes.every((code) => typeof code === 'string') ? codes : [];
}

/** A new set with no codes is no success: the learner must make another one. */
function newCodes(data: unknown): string[] | null {
  const codes = recoveryCodes(data);
  return codes.length ? codes : null;
}

/** What a route of the generated client gives back. */
export interface Answer {
  data?: unknown;
  error?: unknown;
  response?: Response;
}

/** The `error` code of the body (docs/specs/auth.md section 8), if it has one. */
export const errorCode = (error: unknown) => (error as { error?: unknown } | undefined)?.error;

async function call<T>(
  send: (signal: AbortSignal) => PromiseLike<Answer>,
  read: (data: unknown) => T | null,
): Promise<Result<T>> {
  const { data, error, response } = await send(AbortSignal.timeout(TIMEOUT_MS));
  if (!response) return failed(error instanceof UpdateNeededError ? 'update_required' : 'network');
  if (!response.ok) {
    const code = errorCode(error);
    const retryAfter = Number(response.headers.get('Retry-After')) || undefined;
    return {
      ok: false,
      failure: { code: typeof code === 'string' ? code : 'unknown', retryAfter },
    };
  }
  const value = read(data);
  return value === null ? failed('unknown') : { ok: true, value };
}

/** For a route whose answer has no body to read. */
const done = (): true => true;

export const authApi = {
  session: () => call((signal) => currentSession({ signal }), sessionInfo),
  login: (username: string, password: string) =>
    call((signal) => login({ body: { username, password }, signal }), sessionInfo),
  /**
   * The value is the recovery codes, which no later response shows again. The new account is not
   * signed in until `session` says so (bead OtherTongue-uei.44).
   */
  signup: (body: SignupRequest) => call((signal) => signup({ body, signal }), recoveryCodes),
  /** A new set of recovery codes. The old ones stop working. */
  renewCodes: (current_password: string) =>
    call((signal) => renewRecoveryCodes({ body: { current_password }, signal }), newCodes),
  recover: (body: RecoverRequest) => call((signal) => recover({ body, signal }), sessionInfo),
  /** The answer is the same whether or not an account matches. */
  resetRequest: (body: ResetRequest) => call((signal) => requestReset({ body, signal }), done),
  resetConfirm: (body: ResetConfirmRequest) =>
    call((signal) => confirmReset({ body, signal }), sessionInfo),
  /** The answer is the same when another account has the address. */
  setEmail: (body: EmailRequest) => call((signal) => setEmail({ body, signal }), done),
  verifyEmail: (token: string) => call((signal) => verifyEmail({ body: { token }, signal }), done),
  logout: () => call((signal) => logout({ body: {}, signal }), done),
};

export type AuthApi = typeof authApi;
