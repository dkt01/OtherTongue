// Written by hand. The generated client calls createClientConfig once, when it is made
// (openapi-ts.config.ts), so every request carries the build number of the app
// (ADR-0015 section 6, rule 4).
import type { CreateClientConfig } from './generated/client.gen';

/** The build that bundles this client defines it (apps/web/vite.config.ts). There is no default. */
declare const __APP_BUILD__: string;

export const createClientConfig: CreateClientConfig = (config) => ({
  ...config,
  headers: { 'OT-App-Build': __APP_BUILD__ },
});
