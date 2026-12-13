// The web server of the end-to-end tests: a production build in the Vite mode `e2e`.

/** `apiUrl` gets the requests to `/api`, from the same origin as the app. */
export const previewServer = (port: number, apiUrl: string) => ({
  command: `npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${port} --strictPort`,
  url: `http://localhost:${port}`,
  reuseExistingServer: false,
  env: { OT_API_URL: apiUrl },
});
