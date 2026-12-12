/** The addresses of the home screen: two tabs, each with an optional chosen lesson. */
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

/** The address of the player for one lesson. */
export const lessonPath = (lessonId: string) => `/lesson/${lessonId}`;

export function homePath({ tab, selected }: HomeRoute): string {
  if (selected) return `/${tab}/${selected}`;
  return tab === 'script' ? '/script' : '/';
}
