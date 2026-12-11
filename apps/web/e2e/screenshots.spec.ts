// The capture of `npm run screenshots` still works. This does not run the command.
import { expect, test } from '@playwright/test';
import { capture } from './lib/capture';
import { THEMES, VIEWPORTS } from './lib/shots';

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
