// The rules of the PR screenshots (`npm run screenshots`, docs/building.md): the matrix, the file
// names and the markdown table. No imports, because Node runs this file directly.

/** The matrix that the owner chose for UI pull requests. */
export const THEMES = ['light', 'dark'] as const;
export const VIEWPORTS = {
  // Taller than `PHONE` in course.ts on purpose: that one is for the layout tests.
  phone: { width: 360, height: 800 },
  desktop: { width: 1280, height: 800 },
} as const;
export type Theme = (typeof THEMES)[number];
export type Device = keyof typeof VIEWPORTS;
export const DEVICES = Object.keys(VIEWPORTS) as Device[];

/** 3 screens make 12 images, the limit for one pull request. */
export const MAX_SCREENS = 3;

/** A route, and the controls to press there, in order, before the image. */
export interface Screen {
  route: string;
  clicks: string[];
}

export const USAGE =
  'Usage: npm run screenshots -w apps/web -- --bead <id> --route <path> [--click <name> ...] ' +
  `(at most ${MAX_SCREENS} screens; each --click applies to the --route before it)`;

/**
 * The addresses of the app (src/App.svelte and src/lib/path/routes.ts). The app shows the lesson
 * list for any other path, so a mistyped route would give an image with the wrong name.
 */
const APP_ROUTE =
  /^\/(?:(?:(?:lessons|script)(?:\/[a-z0-9-]{1,64})?|lesson\/[a-z0-9-]{1,64}|dictionary(?:\/[a-z0-9-]{1,64})?)\/?|progress\/?|you|help|sign-in|sign-up|settings|privacy)?$/;

/** These pages show to a person who is not signed in. */
export const isSignedOutRoute = (route: string) =>
  route === '/sign-in' || route === '/sign-up' || route === '/privacy';

/**
 * `script` and `/script` are the same route, and `home` is `/`. Git Bash on Windows changes an
 * argument that starts with `/` into a Windows path, so the forms with no `/` work there.
 */
export function normalizeRoute(input: string): string {
  if (input === 'home') return '/';
  const route = input.startsWith('/') ? input : `/${input}`;
  if (!APP_ROUTE.test(route)) {
    throw new Error(
      `Not a route of the app: ${input}. Use home, lessons, lessons/<id>, script, script/<id>, you, progress, ` +
        'lesson/<id>, dictionary, dictionary/<id>, help, sign-in, sign-up, privacy or settings. In Git ' +
        'Bash, do not start it with "/".',
    );
  }
  return route;
}

/**
 * The app also shows a list for a lesson id that it does not have, or for a speech lesson under
 * `script/`. `rows` is the course that the screenshots use.
 */
export function assertKnownLesson(
  route: string,
  rows: readonly { id: string; type?: unknown; strand?: unknown }[],
): void {
  const [, area, id] = route.split('/');
  if (!id || area === 'dictionary') return;
  const lesson = rows.find((row) => row.type === 'lesson' && row.id === id);
  if (!lesson) throw new Error(`The test course has no lesson ${id} (route ${route}).`);
  if (area === 'script' && lesson.strand !== 'script') {
    throw new Error(`${id} is not a script lesson (route ${route}).`);
  }
}

export function parseShotArgs(args: readonly string[]): { bead: string; screens: Screen[] } {
  let bead = '';
  const screens: Screen[] = [];
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = [args[i], args[i + 1]];
    if (value === undefined) throw new Error(USAGE);
    if (flag === '--bead') bead = value.replace(/^OtherTongue-/, '');
    else if (flag === '--route') screens.push({ route: normalizeRoute(value), clicks: [] });
    else if (flag === '--click' && value && screens.length > 0) screens.at(-1)!.clicks.push(value);
    else throw new Error(USAGE);
  }
  // The id becomes a folder name.
  if (!/^[A-Za-z0-9]+(\.[A-Za-z0-9]+)*$/.test(bead) || screens.length === 0) throw new Error(USAGE);
  if (screens.length > MAX_SCREENS) throw new Error(`At most ${MAX_SCREENS} screens for each PR.`);
  if (new Set(screens.map((screen) => JSON.stringify(screen))).size < screens.length) {
    throw new Error('A screen is there twice: the same route with the same clicks.');
  }
  return { bead, screens };
}

/** Screenshots can become public, so they come only from a server on this machine. */
export function assertLocalUrl(url: string): void {
  const { hostname } = new URL(url);
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    throw new Error(`Screenshots need a localhost address, not ${url}`);
  }
}

export function slug(route: string): string {
  return route.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'home';
}

/**
 * The first part of the file names of each screen. A route can be there more than once, with other
 * clicks: its second screen gets `-2`.
 */
export function screenNames(screens: readonly Screen[]): string[] {
  const names: string[] = [];
  for (const { route } of screens) {
    let name = slug(route);
    for (let n = 2; names.includes(name); n += 1) name = `${slug(route)}-${n}`;
    names.push(name);
  }
  return names;
}

export const shotName = (name: string, theme: Theme, device: Device) =>
  `${name}-${theme}-${device}.png`;

/** From the repository root. */
export const shotsDir = (bead: string) => `scratchpad/${bead}/shots`;

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * One Light and Dark by Phone and Desktop table for each screen. `gh --attach` replaces only
 * markdown image links (not `<img>`), and it reads each path from the folder where it runs.
 */
export function packetMarkdown(bead: string, screens: readonly Screen[]): string {
  const size = (device: Device) => `${VIEWPORTS[device].width}x${VIEWPORTS[device].height}`;
  const names = screenNames(screens);
  const tables = screens.map(({ route, clicks }, index) => {
    const title = clicks.length ? `\`${route}\` after: ${clicks.join(', ')}` : `\`${route}\``;
    // A bracket or a bar in a name would break the image link or the table.
    const pressed = clicks.join(', ').replace(/[[\]()|\r\n]+/g, ' ');
    const alt = clicks.length ? `${route} after ${pressed}` : route;
    const head = DEVICES.map((device) => `${capitalize(device)} ${size(device)}`);
    const body = THEMES.map((theme) => {
      const cells = DEVICES.map(
        (device) =>
          `![${alt}, ${theme} theme, ${device}](${shotsDir(bead)}/${shotName(names[index]!, theme, device)})`,
      );
      return `| ${capitalize(theme)} | ${cells.join(' | ')} |`;
    });
    return [title, '', `| | ${head.join(' | ')} |`, '| --- | --- | --- |', ...body].join('\n');
  });
  return `${tables.join('\n\n')}\n`;
}

/** The `--attach` options for `gh pr create`, `gh pr edit` or `gh pr comment`. */
export function attachOptions(bead: string, screens: readonly Screen[]): string {
  return screenNames(screens)
    .flatMap((name) =>
      THEMES.flatMap((theme) =>
        DEVICES.map((device) => `--attach ${shotsDir(bead)}/${shotName(name, theme, device)}`),
      ),
    )
    .join(' ');
}
