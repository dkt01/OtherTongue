/** Which account form takes the place of the page. */
import {
  EMAIL_PATH,
  FORGOT_PATH,
  isPrivacyPath,
  isReviewPath,
  NEW_CODES_PATH,
  RECOVER_PATH,
  RESET_PATH,
  SIGN_IN_PATH,
  SIGN_UP_PATH,
  VERIFY_EMAIL_PATH,
} from '../path/routes';
import type { Status } from './auth.svelte';
import type { Screen } from './messages';

const PAGES: Record<string, Screen> = {
  [SIGN_IN_PATH]: 'signIn',
  [SIGN_UP_PATH]: 'signUp',
  [RECOVER_PATH]: 'recover',
  [FORGOT_PATH]: 'forgot',
  [RESET_PATH]: 'reset',
  [VERIFY_EMAIL_PATH]: 'verify',
};

/** True for the address of an account form. */
export const isAccountPath = (path: string) => Object.hasOwn(PAGES, path);

/** True for a page of an account task that works only online, with a session. */
export const needsSession = (path: string) => path === EMAIL_PATH || path === NEW_CODES_PATH;

/**
 * `null`: the page of the path shows. With no user, every path but the privacy note shows a form.
 * The mailed links and the request for a reset link work for anyone, also for a signed-in person.
 */
export function accountScreen(path: string, status: Status, expired: boolean): Screen | null {
  if (isPrivacyPath(path)) return null;
  const page = isAccountPath(path) ? PAGES[path]! : null;
  if (page === 'reset' || page === 'forgot' || page === 'verify') return page;
  if (status === 'signedOut') return page ?? 'signIn';
  // /review and the pages of `needsSession` work only online, with a session. So they ask for the
  // sign-in on the spot, and show again after it.
  if (expired && (isReviewPath(path) || needsSession(path))) return 'signIn';
  // A person whose session ended signs in again, or first gets a new password.
  return expired && page !== 'signUp' ? page : null;
}
