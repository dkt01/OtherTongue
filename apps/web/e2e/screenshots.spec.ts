// The capture of `npm run screenshots` still works. This does not run the command.
import { expect, test } from '@playwright/test';
import { capture, QUIZ_LESSON } from './lib/capture';
import { THEMES, VIEWPORTS } from './lib/shots';

test('clicks lead to a lesson step that has no address', async ({ browser, baseURL }, testInfo) => {
  const step = await capture(
    browser,
    baseURL!,
    {
      route: '/lesson/te-lesson-1',
      clicks: ['Start lesson', 'Keep letters'],
      theme: 'light',
      device: 'phone',
    },
    testInfo.outputPath('step.png'),
  );
  expect(step.text).toContain('New words');
});

test('clicks lead to a quiz step and to its result', async ({ browser, baseURL }, testInfo) => {
  const screen = { route: `/lesson/${QUIZ_LESSON}`, theme: 'light', device: 'phone' } as const;
  const clicks = ['Start lesson', 'Keep letters'];
  const quiz = await capture(
    browser,
    baseURL!,
    { ...screen, clicks },
    testInfo.outputPath('quiz.png'),
  );
  expect(quiz.text).toContain('Check');
  expect(quiz.text).not.toContain('You chose the right answer');
  const result = await capture(
    browser,
    baseURL!,
    { ...screen, clicks: [...clicks, 'older sister', 'Check'] },
    testInfo.outputPath('result.png'),
  );
  expect(result.text).toContain('You chose the right answer');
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
