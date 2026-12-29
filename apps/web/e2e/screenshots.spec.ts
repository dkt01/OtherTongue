// The capture of `npm run screenshots` still works. This does not run the command.
import { expect, test } from '@playwright/test';
import { capture } from './lib/capture';
import { THEMES, VIEWPORTS } from './lib/shots';

test('clicks lead to a lesson step that has no address', async ({ browser, baseURL }, testInfo) => {
  const screen = { route: '/lesson/te-lesson-1', theme: 'light', device: 'phone' } as const;
  const start = await capture(browser, baseURL!, screen, testInfo.outputPath('start.png'));
  const step = await capture(
    browser,
    baseURL!,
    { ...screen, clicks: ['Start lesson', 'Keep letters'] },
    testInfo.outputPath('step.png'),
  );
  expect(step.png.equals(start.png)).toBe(false);
});

test('the home screenshot is the page only, and differs between light and dark', async ({
  browser,
  baseURL,
}, testInfo) => {
  const [light, dark] = await Promise.all(
    THEMES.map((theme) =>
      capture(
        browser,
        baseURL!,
        { route: '/', theme, device: 'phone' },
        testInfo.outputPath(`${theme}.png`),
      ),
    ),
  );
  // Width and height in the PNG header: the viewport, with no browser frame.
  expect([light!.png.readUInt32BE(16), light!.png.readUInt32BE(20)]).toEqual([
    VIEWPORTS.phone.width,
    VIEWPORTS.phone.height,
  ]);
  // The theme changed, not only some bytes of the image.
  expect(dark!.background).not.toBe(light!.background);
  expect(dark!.png.equals(light!.png)).toBe(false);
});
