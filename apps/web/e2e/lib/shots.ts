// The rules of the PR screenshots (`npm run screenshots`, docs/building.md): the matrix, the file
// names and the markdown table. No imports, because Node runs this file directly.

/** The matrix that the owner chose for UI pull requests. */
export const THEMES = ['light', 'dark'] as const;
export const VIEWPORTS = {
  phone: { width: 360, height: 800 },
  desktop: { width: 1280, height: 800 },
} as const;
export type Theme = (typeof THEMES)[number];
export type Device = keyof typeof VIEWPORTS;
export const DEVICES = Object.keys(VIEWPORTS) as Device[];

/** 3 screens make 12 images, the limit for one pull request. */
export const MAX_ROUTES = 3;

export const USAGE =
  'Usage: npm run screenshots -w apps/web -- --bead <id> --route <path> [--route <path>] [--route <path>]';

/**
 * `script` and `/script` are the same route, and `home` is `/`. Git Bash on Windows changes an
 * argument that starts with `/` into a Windows path, so the forms with no `/` work there.
 */
export function normalizeRoute(input: string): string {
  if (input === 'home') return '/';
  const route = input.startsWith('/') ? input : `/${input}`;
  // `//host/path` is an address on another server.
  if (!/^\/(?!\/)[A-Za-z0-9._~/-]*$/.test(route)) {
    throw new Error(
      `Not a route of the app: ${input}. In Git Bash, write it with no leading "/", or "home".`,
    );
  }
  return route;
}

export function parseShotArgs(args: readonly string[]): { bead: string; routes: string[] } {
  let bead = '';
  const routes: string[] = [];
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = [args[i], args[i + 1]];
    if (value === undefined) throw new Error(USAGE);
    if (flag === '--bead') bead = value.replace(/^OtherTongue-/, '');
    else if (flag === '--route') routes.push(normalizeRoute(value));
    else throw new Error(USAGE);
  }
  // The id becomes a folder name.
  if (!/^[A-Za-z0-9]+(\.[A-Za-z0-9]+)*$/.test(bead) || routes.length === 0) throw new Error(USAGE);
  if (routes.length > MAX_ROUTES) throw new Error(`At most ${MAX_ROUTES} routes for each PR.`);
  if (new Set(routes.map(slug)).size < routes.length) throw new Error('A route is there twice.');
  return { bead, routes };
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

export const shotName = (route: string, theme: Theme, device: Device) =>
  `${slug(route)}-${theme}-${device}.png`;

/** From the repository root. */
export const shotsDir = (bead: string) => `scratchpad/${bead}/shots`;

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * One Light and Dark by Phone and Desktop table for each route. `gh --attach` replaces only
 * markdown image links (not `<img>`), and it reads each path from the folder where it runs.
 */
export function packetMarkdown(bead: string, routes: readonly string[]): string {
  const size = (device: Device) => `${VIEWPORTS[device].width}x${VIEWPORTS[device].height}`;
  const tables = routes.map((route) => {
    const head = DEVICES.map((device) => `${capitalize(device)} ${size(device)}`);
    const body = THEMES.map((theme) => {
      const cells = DEVICES.map(
        (device) =>
          `![${route}, ${theme} theme, ${device}](${shotsDir(bead)}/${shotName(route, theme, device)})`,
      );
      return `| ${capitalize(theme)} | ${cells.join(' | ')} |`;
    });
    return [`\`${route}\``, '', `| | ${head.join(' | ')} |`, '| --- | --- | --- |', ...body].join(
      '\n',
    );
  });
  return `${tables.join('\n\n')}\n`;
}

/** The `--attach` options for `gh pr create`, `gh pr edit` or `gh pr comment`. */
export function attachOptions(bead: string, routes: readonly string[]): string {
  return routes
    .flatMap((route) =>
      THEMES.flatMap((theme) =>
        DEVICES.map((device) => `--attach ${shotsDir(bead)}/${shotName(route, theme, device)}`),
      ),
    )
    .join(' ');
}
