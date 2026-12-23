/** The addresses of the home screen: three tabs. Lessons and Script have an optional chosen lesson. */
export type Tab = 'lessons' | 'script' | 'progress';

export interface HomeRoute {
  tab: Tab;
  selected: string | null;
}

const PATH = /^\/(lessons|script|progress)(?:\/([a-z0-9-]{1,64}))?\/?$/;

/** Any other path shows the lesson list. */
export function parseHomePath(pathname: string): HomeRoute {
  const match = PATH.exec(pathname);
  if (!match) return { tab: 'lessons', selected: null };
  const tab = match[1] as Tab;
  // The Progress tab has no chosen lesson.
  return { tab, selected: tab === 'progress' ? null : (match[2] ?? null) };
}

export const SIGN_IN_PATH = '/sign-in';
export const SIGN_UP_PATH = '/sign-up';
export const SETTINGS_PATH = '/settings';
/** The review portal (docs/specs/review-portal.md section 8). */
export const REVIEW_PATH = '/review';
export const isReviewPath = (path: string) => path === REVIEW_PATH || path === `${REVIEW_PATH}/`;
/** A new password with a recovery code. */
export const RECOVER_PATH = '/recover';
/** Ask for a reset email. */
export const FORGOT_PATH = '/forgot-password';
/** The page of the mailed link. The API mail templates have the same path. */
export const RESET_PATH = '/reset-password';
/** The page of the mailed verification link. The API mail templates have the same path. */
export const VERIFY_EMAIL_PATH = '/verify-email';
/** Add or change the email address. It needs a session. */
export const EMAIL_PATH = '/email';
/** Make a new set of recovery codes. It needs a session. */
export const NEW_CODES_PATH = '/recovery-codes';

/** The privacy note. Anyone can read it, with or without a session. */
export const PRIVACY_PATH = '/privacy';
export const isPrivacyPath = (path: string) => path === PRIVACY_PATH || path === `${PRIVACY_PATH}/`;
/** Marks the history entry of the privacy note that has the sign-up page before it. */
export const FROM_SIGN_UP = 'otFromSignUp';

/** Dictionary search (docs/specs/dictionary.md section 11.3). */
export const DICTIONARY_PATH = '/dictionary';

/** Help. It has the way to see the welcome page again. */
export const HELP_PATH = '/help';
/** The welcome page, opened again from Help. */
export const WELCOME_PATH = '/welcome';

/** The address of the player for one lesson. */
export const lessonPath = (lessonId: string) => `/lesson/${lessonId}`;

export function homePath({ tab, selected }: HomeRoute): string {
  if (selected) return `/${tab}/${selected}`;
  if (tab === 'progress') return '/progress';
  return tab === 'script' ? '/script' : '/';
}
