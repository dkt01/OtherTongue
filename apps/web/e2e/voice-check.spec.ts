// The device voice check page (voice-check/), with a pretend speechSynthesis. It shows nothing
// about real voices: bead OtherTongue-6l7.177 tests those on phones.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { ports } from './lib/ports';

const ORIGIN = `http://localhost:${ports.voiceCheck}`;
test.use({ baseURL: ORIGIN });

interface Voice {
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
  voiceURI: string;
}

interface Spoken {
  text: string;
  lang: string;
  voiceName: string | undefined;
  voiceLang: string | undefined;
}

type Behaviour = 'speaks' | 'fails' | 'hangs';

declare global {
  interface Window {
    fakeSpeech: { spoken: Spoken[]; setVoices(voices: Voice[]): void };
  }
}

function voice(name: string, lang: string, localService = true, isDefault = false): Voice {
  return { name, lang, localService, default: isDefault, voiceURI: name };
}

const ENGLISH = voice('Samantha', 'en-US', true, true);
const HINDI = voice('Lekha', 'hi-IN');
const TELUGU_ONLINE = voice('Google Telugu', 'te-IN', false);
const TELUGU_LOCAL = voice('Geeta', 'te-IN');

async function pretendSpeech(page: Page, voices: Voice[], behaviour: Behaviour = 'speaks') {
  await page.addInitScript(
    ({ voices, behaviour }) => {
      let list = voices;
      const spoken: Spoken[] = [];
      class Utterance {
        voice: Voice | null = null;
        lang = '';
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((event: { error: string }) => void) | null = null;
        constructor(readonly text: string) {}
      }
      const synth = Object.assign(new EventTarget(), {
        getVoices: () => list,
        cancel: () => {},
        speak(u: Utterance) {
          spoken.push({
            text: u.text,
            lang: u.lang,
            voiceName: u.voice?.name,
            voiceLang: u.voice?.lang,
          });
          if (behaviour === 'hangs') return;
          setTimeout(() => {
            if (behaviour === 'fails') return u.onerror?.({ error: 'synthesis-failed' });
            u.onstart?.();
            u.onend?.();
          }, 5);
        },
      });
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        configurable: true,
        value: Utterance,
      });
      window.fakeSpeech = {
        spoken,
        setVoices(next) {
          list = next;
          synth.dispatchEvent(new Event('voiceschanged'));
        },
      };
    },
    { voices, behaviour },
  );
}

const spoken = (page: Page) => page.evaluate(() => window.fakeSpeech.spoken);
const results = (page: Page) => page.locator('[data-item]');
const voiceStatus = (page: Page) => page.locator('#voice-status');
const speakStatus = (page: Page) => page.locator('#speak-status');
const DIST = new URL('../voice-check/dist/', import.meta.url);
const speakButton = (page: Page, id: string) =>
  page.getByRole('button', { name: new RegExp(`^Speak item ${id}:`) });

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Saved for offline use.')).toBeVisible();
}

async function report(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Copy report' }).click();
  await expect(page.getByText('Report copied.')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('lists every voice and picks the Telugu voice on the device', async ({ page }) => {
  await pretendSpeech(page, [ENGLISH, TELUGU_ONLINE, TELUGU_LOCAL, HINDI]);
  await open(page);

  await expect(voiceStatus(page)).toHaveText('Telugu voice found: 2 of 4 voices are Telugu.');
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows).toHaveCount(4);
  // Name, language, localService, default, Telugu.
  await expect(rows.filter({ hasText: 'Samantha' }).locator('th, td')).toHaveText([
    'Samantha',
    'en-US',
    'yes',
    'yes',
    'no',
  ]);
  await expect(rows.filter({ hasText: 'Google Telugu' }).locator('th, td')).toHaveText([
    'Google Telugu',
    'te-IN',
    'no',
    'no',
    'yes',
  ]);
  const choice = page.getByLabel('Telugu voice to use');
  await expect(choice.locator('option')).toHaveText([
    'Geeta (te-IN, on device)',
    'Google Telugu (te-IN, online)',
  ]);
  await expect(choice.locator('option:checked')).toHaveText('Geeta (te-IN, on device)');
});

test('speaks all 20 items with the Telugu voice only', async ({ page }) => {
  await pretendSpeech(page, [ENGLISH, HINDI, TELUGU_LOCAL]);
  await open(page);

  await page.getByRole('button', { name: 'Speak all' }).click();

  await expect(speakStatus(page)).toHaveText('Done. The browser spoke 20 of 20 items.');
  await expect(results(page)).toHaveText(Array<string>(20).fill('Result: spoke'));
  const calls = await spoken(page);
  expect(calls).toHaveLength(20);
  for (const call of calls) {
    expect(call).toMatchObject({ voiceName: 'Geeta', voiceLang: 'te-IN', lang: 'te-IN' });
  }
});

test('speaks one item with the voice that the tester selects', async ({ page }) => {
  await pretendSpeech(page, [TELUGU_LOCAL, TELUGU_ONLINE]);
  await open(page);

  await page.getByLabel('Telugu voice to use').selectOption({ index: 1 });
  await speakButton(page, '01').click();

  await expect(speakStatus(page)).toHaveText('Item 01: spoke.');
  expect(await spoken(page)).toEqual([
    { text: 'అమ్మ', lang: 'te-IN', voiceName: 'Google Telugu', voiceLang: 'te-IN' },
  ]);
});

test('with no Telugu voice, it says so and never speaks', async ({ page }) => {
  await pretendSpeech(page, [ENGLISH, HINDI, voice('Valluvar', 'ta-IN')]);
  await open(page);

  await expect(voiceStatus(page)).toContainText('No Telugu voice on this device.');
  await expect(page.getByLabel('Telugu voice to use')).toBeHidden();

  await speakButton(page, '01').click();
  await expect(speakStatus(page)).toHaveText('No Telugu voice. Nothing was spoken.');
  await page.getByRole('button', { name: 'Speak all' }).click();
  await expect(results(page)).toHaveText(
    Array<string>(20).fill('Result: not spoken: no Telugu voice'),
  );
  expect(await spoken(page)).toEqual([]);

  const text = await report(page);
  expect(text).toContain('Telugu voice selected: none');
  expect(text).toContain('- 01 అమ్మ (amma): not spoken: no Telugu voice');
});

test('does not speak after the Telugu voice goes away', async ({ page }) => {
  await pretendSpeech(page, [ENGLISH, TELUGU_LOCAL]);
  await open(page);
  await expect(voiceStatus(page)).toContainText('Telugu voice found');

  // No `voiceschanged` event: the page must look again before it speaks.
  await page.evaluate((english) => {
    window.speechSynthesis.getVoices = () => [english as SpeechSynthesisVoice];
  }, ENGLISH);
  await speakButton(page, '01').click();

  await expect(speakStatus(page)).toHaveText('No Telugu voice. Nothing was spoken.');
  await expect(voiceStatus(page)).toContainText('No Telugu voice');
  expect(await spoken(page)).toEqual([]);
});

test('finds a voice that the browser loads late', async ({ page }) => {
  await pretendSpeech(page, []);
  await open(page);

  await page.evaluate((v) => window.fakeSpeech.setVoices([v]), TELUGU_LOCAL);

  await expect(voiceStatus(page)).toHaveText('Telugu voice found: 1 of 1 voices is Telugu.');
});

test('says that there is no Telugu voice when the list stays empty', async ({ page }) => {
  await pretendSpeech(page, []);
  await open(page);

  await expect(voiceStatus(page)).toHaveText('No Telugu voice: this browser lists no voices.', {
    timeout: 10_000,
  });
});

test('works without speech synthesis', async ({ page }) => {
  await page.addInitScript(() => {
    // `delete` on window is not enough: the property is on the prototype chain.
    Reflect.deleteProperty(window, 'speechSynthesis');
    Reflect.deleteProperty(Window.prototype, 'speechSynthesis');
  });
  await open(page);

  await expect(voiceStatus(page)).toHaveText('No Telugu voice: this browser cannot speak text.');
  await speakButton(page, '01').click();
  await expect(page.locator('[data-item="01"]')).toHaveText('Result: not spoken: no Telugu voice');
});

test('shows the error of the browser for an item', async ({ page }) => {
  await pretendSpeech(page, [TELUGU_LOCAL], 'fails');
  await open(page);

  await speakButton(page, 'L1').click();

  await expect(results(page).first()).toHaveText('Result: error: synthesis-failed');
});

test('Stop ends "Speak all"', async ({ page }) => {
  await pretendSpeech(page, [TELUGU_LOCAL], 'hangs');
  await open(page);

  await page.getByRole('button', { name: 'Speak all' }).click();
  await page.getByRole('button', { name: 'Stop' }).click();

  await expect(speakStatus(page)).toHaveText('Stopped.');
  await expect(results(page)).toHaveText(Array<string>(20).fill('Result: not tried'));
  expect(await spoken(page)).toHaveLength(1);
});

test('copies one report with browser, OS version, voices, mode and results', async ({ page }) => {
  await pretendSpeech(page, [ENGLISH, TELUGU_LOCAL]);
  await open(page);
  await speakButton(page, '01').click();
  await expect(speakStatus(page)).toHaveText('Item 01: spoke.');
  await page.getByLabel(/Phone OS version/).fill('18.6');

  const text = await report(page);

  expect(text).toContain('Mode now: browser tab, online');
  expect(text).toContain('Saved for offline use: yes');
  expect(text).toContain(`Browser: ${await page.evaluate(() => navigator.userAgent)}`);
  expect(text).toContain('OS version typed by the tester: 18.6');
  expect(text).toContain('- Samantha | lang=en-US | localService=yes | default=yes');
  expect(text).toContain('- Geeta | lang=te-IN | localService=yes | default=no');
  expect(text).toMatch(
    /- 01 అమ్మ \(amma\): spoke \[Geeta; browser tab, online; \d+\.\d\d s from start to end\]/,
  );
  expect(text).toContain('- 02 నాన్న (nanna): not tried');
  await expect(page.getByLabel('Report text')).toHaveValue(text.replaceAll('\r\n', '\n'));
});

test('shows the report to copy by hand when the clipboard fails', async ({ page }) => {
  await pretendSpeech(page, [TELUGU_LOCAL]);
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
  });
  await open(page);

  await page.getByRole('button', { name: 'Copy report' }).click();

  await expect(page.getByText('Could not copy.')).toBeVisible();
  await expect(page.getByLabel('Report text')).toBeFocused();
});

test('installed, with no network after the first load, it opens and speaks', async ({
  page,
  context,
}) => {
  // What iOS sets in an app from the home screen. Chromium cannot pretend `display-mode`.
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await pretendSpeech(page, [TELUGU_LOCAL]);
  await open(page);

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByText('Mode: installed app, offline.')).toBeVisible();
  await expect(page.getByText('Saved for offline use.')).toBeVisible();
  await speakButton(page, '01').click();
  await expect(speakStatus(page)).toHaveText('Item 01: spoke.');
  expect(await report(page)).toContain('- 01 అమ్మ (amma): spoke [Geeta; installed app, offline;');
});

test('saves every built file for offline use', async ({ page }) => {
  await open(page);

  const saved = await page.evaluate(async () => {
    const cache = await caches.open('ot-voice-check-v1');
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });

  // The service worker does not save itself, and it saves index.html as the folder.
  const built = readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
    .map((entry) => (entry.name === 'index.html' ? '/' : `/${entry.name}`));
  expect(saved.sort()).toEqual(built.sort());
});

test('the built page uses relative addresses, because Pages serves a sub-folder', () => {
  const html = readFileSync(new URL('index.html', DIST), 'utf8');
  const addresses = [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((match) => match[1]);

  expect(addresses).toHaveLength(5);
  for (const address of addresses) expect(address).toMatch(/^\.\//);
});

test('says so when the page cannot be saved for offline use', async ({ page }) => {
  // A worker whose install fails: `ready` never settles.
  await page.addInitScript(() => {
    const worker = Object.assign(new EventTarget(), { state: 'redundant' });
    Object.defineProperty(navigator.serviceWorker, 'ready', { value: new Promise(() => {}) });
    navigator.serviceWorker.register = () =>
      Promise.resolve({ installing: worker, active: null } as unknown as ServiceWorkerRegistration);
  });
  await pretendSpeech(page, [TELUGU_LOCAL]);
  await page.goto('/');

  await expect(page.getByText('Could not save this page for offline use.')).toBeVisible();
});

test('is quiet while the voice speaks, and shows the item id', async ({ page }) => {
  await pretendSpeech(page, [TELUGU_LOCAL], 'hangs');
  await open(page);
  await expect(page.getByRole('listitem').first()).toContainText('L1 అ');

  await speakButton(page, 'L1').click();

  await expect(results(page).first()).toHaveText('Result: speaking…');
  await expect(speakStatus(page)).toHaveText('');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(results(page).first()).toHaveText('Result: not tried');
});

test('sends no data: no request while in use, and the page blocks fetch', async ({
  page,
  context,
}) => {
  const requests: { url: string; method: string; body: string | null }[] = [];
  context.on('request', (request) =>
    requests.push({ url: request.url(), method: request.method(), body: request.postData() }),
  );
  await pretendSpeech(page, [ENGLISH, TELUGU_LOCAL]);
  await open(page);

  // Loading the page: plain GETs of its own files, with nothing in the URL.
  expect(requests.length).toBeGreaterThan(0);
  for (const { url, method, body } of requests) {
    expect(new URL(url).origin).toBe(ORIGIN);
    expect(new URL(url).search).toBe('');
    expect(method).toBe('GET');
    expect(body).toBeNull();
  }
  await page.waitForLoadState('networkidle');
  requests.length = 0;

  // Using the page: no request at all.
  await page.getByRole('button', { name: 'Speak all' }).click();
  await expect(speakStatus(page)).toHaveText('Done. The browser spoke 20 of 20 items.');
  await page.getByLabel(/Phone OS version/).fill('18.6');
  await report(page);
  expect(requests).toEqual([]);

  // The content security policy stops a request from the page, also to its own site.
  const sent = await page.evaluate(() =>
    fetch('./manifest.webmanifest').then(
      () => true,
      () => false,
    ),
  );
  expect(sent).toBe(false);
  expect(await page.evaluate(() => document.cookie + localStorage.length)).toBe('0');
});

test('works with the keyboard only', async ({ page }) => {
  await pretendSpeech(page, [TELUGU_LOCAL]);
  await open(page);

  await page.getByRole('button', { name: 'Check voices again' }).focus();
  // Next: the voice table (it can scroll), "Speak all", "Stop", then the first item.
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Tab');
  await expect(speakButton(page, 'L1')).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(speakStatus(page)).toHaveText('Item L1: spoke.');
  await expect(speakButton(page, 'L1')).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
  for (const [name, voices] of [
    ['a Telugu voice', [ENGLISH, TELUGU_LOCAL]],
    ['no Telugu voice', [ENGLISH]],
  ] as const) {
    test(`no axe violations with ${name}, ${colorScheme} theme, phone width`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 360, height: 740 });
      await pretendSpeech(page, [...voices]);
      await open(page);
      await report(page);

      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();

      expect(
        scan.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`)),
      ).toEqual([]);
      expect(scan.passes.map((p) => p.id)).toContain('color-contrast');
      // The page itself never scrolls sideways; only the voice table can.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        360,
      );
    });
  }
}
