/** The words for each failure of the account forms (design/OtherTongue-uei.42). */
import type { Failure } from './api';

export type Screen =
  'signIn' | 'signUp' | 'recover' | 'forgot' | 'reset' | 'email' | 'verify' | 'newCodes';
export type Field = 'invite_code' | 'username' | 'password' | 'email' | 'code' | 'identifier';

export interface FormError {
  /** The field to mark. `null`: the failure is of the whole form. */
  field: Field | null;
  text: string;
  /** Offer a sign-in with this username: the account can be the learner's own. */
  signInAs?: string;
}

const FIELD_ERRORS: Record<string, [Field, string]> = {
  invalid_invite: ['invite_code', 'This invite code does not work. Ask for a new one.'],
  username_taken: [
    'username',
    'That username is taken. Choose another. If you just made this account, sign in.',
  ],
  invalid_username: [
    'username',
    'Use 3 to 32 letters or numbers, all from one alphabet. You can also use _, - and . between ' +
      'them. Some names are reserved. If the app does not accept your name, choose another.',
  ],
  weak_password: ['password', 'Use 12 characters or more, and do not use a common password.'],
  invalid_email: [
    'email',
    'Check the email address. Only English letters, numbers and symbols work.',
  ],
  step_up_failed: ['password', 'That password is not correct. Check it and try again.'],
};

const TO_DO: Record<Screen, string> = {
  signIn: 'sign in',
  signUp: 'create an account',
  recover: 'use a recovery code',
  forgot: 'ask for a reset email',
  reset: 'set a new password',
  email: 'add or change your email address',
  verify: 'verify your email address',
  newCodes: 'make new recovery codes',
};

/**
 * After these, the API did not replace the recovery codes (docs/specs/auth.md section 5.6), or
 * the app sent nothing (`stale`). `step_up_failed` keeps them too: it is a field error above.
 */
const CODES_KEPT = ['unauthenticated', 'rate_limited', 'busy', 'update_required', 'stale'];

export const offlineText = (screen: Screen) =>
  `You are offline. Connect to the internet to ${TO_DO[screen]}.`;

export function waitText(seconds: number): string {
  // The daily limit of new recovery codes can ask for almost a day.
  const [count, unit] =
    seconds < 60
      ? [Math.max(1, seconds), 'second']
      : seconds < 2 * 60 * 60
        ? [Math.ceil(seconds / 60), 'minute']
        : [Math.ceil(seconds / 3600), 'hour'];
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/**
 * A sign-up whose answer got lost gives `username_taken` on the next try (ADR-0004 section 9,
 * docs/specs/auth.md section 5.2). So that failure, and a new account with no session, offer a
 * sign-in with `username`.
 */
export function formError(
  failure: Failure,
  screen: Screen,
  online: boolean,
  username = '',
): FormError {
  const offer = failure.code === 'username_taken' || failure.code === 'sign_in_needed';
  const signInAs = screen === 'signUp' && offer ? username.trim() : undefined;
  const field = FIELD_ERRORS[failure.code];
  if (field) return { field: field[0], text: field[1], signInAs };
  // With no clear answer, the server can have made the codes, and then the old ones are gone.
  if (screen === 'newCodes' && !CODES_KEPT.includes(failure.code)) {
    const text =
      'We did not get the new codes. Your old codes may not work now. Make new codes again, ' +
      'then save the set that shows.';
    return { field: null, text };
  }
  const text = (() => {
    switch (failure.code) {
      case 'invalid_credentials':
        return 'We could not sign you in with that username and password. Check both and try again.';
      case 'invalid_recovery':
        return 'We could not use that username and recovery code. Check both. Each code works once.';
      case 'invalid_token': {
        const text =
          'This link does not work. It was used, it is older than 30 minutes, or a newer email ' +
          'replaced it.';
        // The page of the verification link says what to do next: it depends on the sign-in.
        return screen === 'verify' ? text : `${text} Ask for a new one.`;
      }
      case 'email_unavailable':
        return screen === 'email'
          ? 'We cannot send email now. Try again later.'
          : 'We cannot send email now. Use a recovery code instead.';
      case 'unauthenticated':
        return 'Your session ended. Sign in again to continue.';
      case 'rate_limited':
        return `Too many tries. Wait ${failure.retryAfter ? waitText(failure.retryAfter) : 'a minute'}, then try again.`;
      case 'busy':
        return 'The server is busy. Try again in a moment.';
      case 'update_required': {
        // A load of the new version drops the token of the link.
        const then = screen === 'verify' ? 'open the link in your email again' : 'try again';
        return `Update needed. This version of the app is too old. Load the new version, then ${then}.`;
      }
      case 'network':
        return online
          ? 'We could not reach the server. Check your connection, then try again.'
          : offlineText(screen);
      case 'stale':
        return 'Another tab changed who is signed in. Load this page again.';
      case 'sign_in_needed':
        return 'Your account is ready, but you are not signed in yet. Sign in to continue.';
      case 'storage':
        return 'This browser could not save your sign-in. Turn off private browsing, then try again.';
      default:
        return 'Something went wrong. Try again in a moment.';
    }
  })();
  return { field: null, text, signInAs };
}
