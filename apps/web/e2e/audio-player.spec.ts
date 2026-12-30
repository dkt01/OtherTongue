// Pack clips: they play with no network, through the service worker, with no device voice.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Response } from '@playwright/test';
import { button, expectStep, fixture, goToStep, openLesson, press } from './lib/lesson';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';
import { spoken } from './lib/speech';

const WORD = 'Play అమ్మ (amma)';
const CLIPS = ['te-amma', 'te-akka'];

/**
 * Silence as 8 kHz mono 8-bit WAV. A clip must be long enough that a loaded machine still sees it
 * play.
 */
function wav(seconds: number): Buffer {
  const samples = 8000 * seconds;
  const data = Buffer.alloc(44 + samples, 128);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + samples, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(samples, 24);
  data.writeUInt32LE(samples, 28);
  data.writeUInt16LE(1, 32);
  data.writeUInt16LE(8, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples, 40);
  return data;
}

/** The fixture lesson with a clip of two words. The third word, అన్న, has none. */
const data = {
  ...fixture,
  records: fixture.records.map((record) =>
    CLIPS.includes(record.id) ? { ...record, audio: `audio/${record.id}.wav` } : record,
  ),
};
const clips = (seconds: number) =>
  Object.fromEntries(CLIPS.map((id) => [`audio/${id}.wav`, wav(seconds)]));
const files = clips(3);

/** A device with no Telugu voice, so that only a clip can make a sound. */
const open = (page: Page) => openLesson(page, { data, files, voice: false, checked: false });

/** The responses to requests for pack audio. */
function clipResponses(page: Page): Response[] {
  const responses: Response[] = [];
  page.on('response', (response) => {
    if (/\/packs\/te-core\/\d+\/audio\//.test(response.url())) responses.push(response);
  });
  return responses;
}

/** Plays with the button, and waits for the clip to reach its end. */
async function playToEnd(page: Page, name: string) {
  const play = button(page, name);
  await play.focus();
  await page.keyboard.press('Enter');
  await expect(play).toHaveAttribute('data-playing', 'true');
  await expect(play).not.toHaveAttribute('data-playing');
}

test('with no network, the service worker plays the clips of the pack', async ({
  page,
  context,
}) => {
  await open(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  const responses = clipResponses(page);

  await press(page, 'Start lesson');
  const play = button(page, WORD);
  await expect(play).toHaveAccessibleDescription('Synthetic voice');
  await expect(play.locator('[lang="te"]')).toHaveText('అమ్మ');
  await expect(page.locator('.panes').getByText('Draft audio')).toHaveCount(0);
  await playToEnd(page, WORD);

  const failure = page.getByText('Audio is not available on this device');
  await expect(failure).toHaveCount(0);
  expect(responses.length).toBeGreaterThan(0);
  for (const response of responses) {
    expect(response.fromServiceWorker()).toBe(true);
    // A media element asks for a range, and Safari plays only a partial answer.
    expect([200, 206]).toContain(response.status());
  }

  // "Slow" also plays to the end.
  await press(page, 'Slow, 0.75×');
  await playToEnd(page, WORD);
  await expect(failure).toHaveCount(0);

  // The word with no clip has no button, and says so. It is word 3 of the step.
  await press(page, 'Next word');
  await press(page, 'Next word');
  await expect(page.locator('.word [data-word]')).toHaveText('అన్న');
  await expect(page.getByText('No audio for this word')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Play/ })).toHaveCount(0);

  // A listening step stays a quiz: its word has a clip. The device voice says nothing.
  for (const name of ['Continue', 'Continue', 'Show answer', 'Continue']) await press(page, name);
  await expectStep(page, 4, 'Listen, then choose the word');
  await playToEnd(page, 'Play audio, item 4');
  await expect(button(page, 'Play audio, item 4')).toHaveAccessibleDescription('Synthetic voice');
  await expect(failure).toHaveCount(0);
  expect(await spoken(page)).toEqual([]);
});

test('a second press stops the clip, and a clip that cannot load shows the failure', async ({
  page,
}) => {
  // Long, so that the second press comes while it plays.
  await openLesson(page, { data, files: clips(60) });
  await goToStep(page, 4);
  const play = button(page, 'Play audio, item 4');
  await press(page, 'Play audio, item 4');
  await expect(play).toHaveAttribute('data-playing', 'true');
  await press(page, 'Play audio, item 4');
  await expect(play).not.toHaveAttribute('data-playing');

  // No cache and no server: the file is gone.
  await page.evaluate(async () => {
    for (const name of await caches.keys())
      if (name.startsWith('ot-pack-te-core')) await caches.delete(name);
  });
  await page.reload();
  await goToStep(page, 4);
  await press(page, 'Play audio, item 4');
  await expect(page.getByText('Audio is not available on this device')).toBeVisible();
  // A clip wins over the device voice, also when it fails.
  expect(await spoken(page)).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a step with a clip has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page);
    await press(page, 'Start lesson');
    await expect(button(page, WORD)).toBeVisible();
    const results = await new AxeBuilder({ page: await atRest(page) })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  });
}
