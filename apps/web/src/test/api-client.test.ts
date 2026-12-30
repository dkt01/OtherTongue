// @vitest-environment node
// Generates the API client from a small document, with the options of the real client, and
// looks at the request that it sends. The committed client changes with the API, so the test
// uses its own document. src/lib/api/client.test.ts tests the client of the app.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient, type UserConfig } from '@hey-api/openapi-ts';
import { afterAll, expect, it } from 'vitest';
import apiClientConfig from '../../../../packages/api-client/openapi-ts.config';
import { buildNumber } from '../../build-number';

const apiClient = fileURLToPath(new URL('../../../../packages/api-client/', import.meta.url));
const web = fileURLToPath(new URL('../../', import.meta.url));
const output = mkdtempSync(join(tmpdir(), 'ot-api-client-'));
// It runs git, so read it once, and outside the time of the test.
const build = buildNumber(web);

afterAll(() => rmSync(output, { recursive: true, force: true }));

type Plugin = NonNullable<UserConfig['plugins']>[number];

const document = {
  openapi: '3.1.0',
  info: { title: 'test', version: '1' },
  paths: {
    '/api/v1/ping': {
      post: { operationId: 'ping', responses: { '200': { description: 'ok' } } },
    },
  },
};

it('the API client sends the build number as OT-App-Build on a request', async () => {
  const config = (await apiClientConfig) as UserConfig;
  const plugins = config.plugins!.map((plugin: Plugin) =>
    typeof plugin === 'object' && 'runtimeConfigPath' in plugin
      ? // The path in the config starts from the folder of the package.
        { ...plugin, runtimeConfigPath: resolve(apiClient, plugin.runtimeConfigPath as string) }
      : plugin,
  );
  await createClient({ input: document, output, plugins, logs: { level: 'silent' } });
  const load = (file: string) => import(/* @vite-ignore */ pathToFileURL(join(output, file)).href);
  const { client } = await load('client.gen.ts');
  const { ping } = await load('sdk.gen.ts');
  const requests: Request[] = [];
  client.setConfig({
    baseUrl: 'http://app.example.test',
    fetch: async (request: Request) => {
      requests.push(request);
      return new Response(null, { status: 200 });
    },
  });

  await ping();
  // A call with headers of its own keeps the build number.
  await ping({ headers: { 'X-Test': '1' } });

  expect(requests.map((r) => r.headers.get('OT-App-Build'))).toEqual([build, build]);
  // The test generates a client and imports it. That is CPU work and a wait for Vite to
  // transform the files. On a loaded computer it takes more than the default 5 s
  // (OtherTongue-hb93).
}, 30_000);
