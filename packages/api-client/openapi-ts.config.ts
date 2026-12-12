import { defineConfig } from '@hey-api/openapi-ts';

// `openapi.json` is a copy of `GET /api/openapi.json` from a running API.
// Git contains it and the output. CI compares both with the API (docs/building.md, "API client").
export default defineConfig({
  input: './openapi.json',
  output: './src/generated',
  plugins: [
    '@hey-api/typescript',
    '@hey-api/sdk',
    // Sends the OT-App-Build header. The path starts from this folder.
    { name: '@hey-api/client-fetch', runtimeConfigPath: './src/runtime-config' },
  ],
});
