// The web server of the end-to-end tests: a production build in the Vite mode `e2e`.

import { BUILD_TIMEOUT_MS } from './timeouts';

// Vite locks each command for the project, mode and config, whatever its port and output folder.
// `vite preview` only reads a finished build, so it takes no lock (`--bypass-lock`). The build keeps
// the lock, because two builds into `dist-e2e` at one time would damage each other. The lock lasts only
// while a build runs. It does not protect a run that already serves `dist-e2e`: a second full run on
// another port can replace those files. Do not start a second full run in the worktree.

/** `apiUrl` gets the requests to `/api`, from the same origin as the app. */
export const previewServer = (port: number, apiUrl: string, host = 'localhost') => ({
  command: `npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --host ${host} --port ${port} --strictPort --bypass-lock`,
  url: `http://${host}:${port}`,
  reuseExistingServer: false,
  timeout: BUILD_TIMEOUT_MS,
  env: { OT_API_URL: apiUrl },
});
