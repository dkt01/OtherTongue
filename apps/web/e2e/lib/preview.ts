// The web server of the end-to-end tests: a production build in the Vite mode `e2e`.

import { BUILD_TIMEOUT_MS } from './timeouts';

/** `apiUrl` gets the requests to `/api`, from the same origin as the app. */
export const previewServer = (port: number, apiUrl: string, host = 'localhost') => ({
  command: `npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --host ${host} --port ${port} --strictPort`,
  url: `http://${host}:${port}`,
  reuseExistingServer: false,
  timeout: BUILD_TIMEOUT_MS,
  env: { OT_API_URL: apiUrl },
});
