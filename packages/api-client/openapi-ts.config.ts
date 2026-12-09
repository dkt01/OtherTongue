import { defineConfig } from '@hey-api/openapi-ts';

// `openapi.json` is a copy of `GET /api/openapi.json` from a running API.
// Git ignores it and the output (docs/building.md, "API client").
export default defineConfig({
  input: './openapi.json',
  output: './src/generated',
});
