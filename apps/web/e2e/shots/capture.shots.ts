// Takes the PR screenshots. Only screenshots.config.ts runs this file, through run.ts.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { capture } from '../lib/capture';
import { DEVICES, screenNames, shotName, THEMES, USAGE, type Screen } from '../lib/shots';

const { OT_SHOTS_DIR: dir, OT_SHOTS_SCREENS: json } = process.env;
if (!dir || !json) throw new Error(USAGE);

const screens = JSON.parse(json) as Screen[];
const names = screenNames(screens);

for (const [index, { route, clicks }] of screens.entries()) {
  const name = names[index]!;
  test(`screenshots of ${name}`, async ({ browser, baseURL }) => {
    // Each of the 4 images presses all the controls again.
    test.setTimeout(test.info().timeout + clicks.length * 5_000);
    for (const theme of THEMES) {
      for (const device of DEVICES) {
        const path = join(dir, shotName(name, theme, device));
        await capture(browser, baseURL!, { route, clicks, theme, device }, path);
        // GitHub refuses an image of more than 10 MB. A page of this app stays far below 1 MB.
        expect(statSync(path).size).toBeLessThan(1_000_000);
      }
    }
  });
}
