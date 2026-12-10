// Takes the PR screenshots. Only screenshots.config.ts runs this file, through run.ts.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { capture } from '../lib/capture';
import { DEVICES, shotName, THEMES } from '../lib/shots';

const { OT_SHOTS_DIR: dir, OT_SHOTS_ROUTES: routes } = process.env;
if (!dir || !routes) throw new Error('Run: npm run screenshots -w apps/web -- --help');

for (const route of JSON.parse(routes) as string[]) {
  test(`screenshots of ${route}`, async ({ browser, baseURL }) => {
    for (const theme of THEMES) {
      for (const device of DEVICES) {
        const path = join(dir, shotName(route, theme, device));
        await capture(browser, baseURL!, { route, theme, device }, path);
        // GitHub refuses an image of more than 10 MB. A page of this app stays far below 1 MB.
        expect(statSync(path).size).toBeLessThan(1_000_000);
      }
    }
  });
}
