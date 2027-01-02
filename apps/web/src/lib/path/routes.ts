/** The addresses of the 2 home pages, Learn and Script. Each can have a chosen lesson. */
export type Tab = 'lessons' | 'script';

export interface HomeRoute {
  tab: Tab;
  selected: string | null;
}

const PATH = /^\/(lessons|script)(?:\/([a-z0-9-]{1,64}))?\/?$/;

/** Any other path shows the lesson list. */
export function parseHomePath(pathname: string): HomeRoute {
  const match = PATH.exec(pathname);
  if (!match) return { tab: 'lessons', selected: null };
  return { tab: match[1] as Tab, selected: match[2] ?? null };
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
/** The landing page of the Dictionary, an entry, and the culture notes. */
export const isDictionaryPath = (path: string) => /^\/dictionary(\/|$)/.test(path);
/**
 * The view "Culture notes" of the Dictionary (docs/specs/festivals.md section 8, rule 1). The
 * path is fixed. No lexeme ID is `culture`: a lexeme ID starts with the language code and a hyphen.
 */
export const CULTURE_PATH = `${DICTIONARY_PATH}/culture`;

/** Help. It has the way to see the welcome page again. */
export const HELP_PATH = '/help';
/** The welcome page, opened again from Help. */
export const WELCOME_PATH = '/welcome';

/** The page "You": progress, the sync state, and the ways to Settings and Help. */
export const YOU_PATH = '/you';
/** `/progress` was the Progress tab. It still opens the page "You". */
export const isYouPath = (path: string) => /^\/(you|progress)(\/|$)/.test(path);

/** The address of the player for one lesson. */
export const lessonPath = (lessonId: string) => `/lesson/${lessonId}`;
/** Matches the address of the player. Group 1 is the ID of the lesson. */
export const LESSON_PATH = /^\/lesson\/([a-z0-9-]{1,64})\/?$/;

export function homePath({ tab, selected }: HomeRoute): string {
  if (selected) return `/${tab}/${selected}`;
  return tab === 'script' ? '/script' : '/';
}
