/**
 * A pretend device voice. The test browser has no Telugu voice of its own, and it cannot report
 * what a real voice said.
 */
import type { Page } from '@playwright/test';

/**
 * `works`: each text starts and ends. `fails`: each text gives an error. `waits`: each text starts
 * and does not end.
 */
export type SpeechMode = 'works' | 'fails' | 'waits';

interface Spoken {
  text: string;
  lang: string;
  rate: number;
}

interface FakeUtterance {
  text: string;
  rate: number;
  voice: { lang: string } | null;
  onstart?: () => void;
  onend?: () => void;
  onerror?: (event: { error: string }) => void;
}

interface FakeSpeech {
  mode: SpeechMode;
  spoken: Spoken[];
  cancels: number;
  current?: FakeUtterance | undefined;
}

type Host = Window & { otSpeech: FakeSpeech };

export async function fakeSpeech(page: Page, lang: string, mode: SpeechMode) {
  await page.addInitScript(
    ({ lang, mode }) => {
      const state: FakeSpeech = { mode, spoken: [], cancels: 0 };
      (window as unknown as Host).otSpeech = state;
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        configurable: true,
        value: class {
          rate = 1;
          voice = null;
          lang = '';
          constructor(public text: string) {}
        },
      });
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          getVoices: () => [{ lang, voiceURI: 'test', localService: true, default: false }],
          addEventListener: () => {},
          removeEventListener: () => {},
          speak(utterance: FakeUtterance) {
            state.current = utterance;
            state.spoken.push({
              text: utterance.text,
              lang: utterance.voice?.lang ?? '',
              rate: utterance.rate,
            });
            setTimeout(() => {
              if (state.current !== utterance) return;
              if (state.mode === 'fails') return utterance.onerror?.({ error: 'synthesis-failed' });
              utterance.onstart?.();
              if (state.mode === 'works') utterance.onend?.();
            }, 10);
          },
          cancel() {
            state.cancels += 1;
            const utterance = state.current;
            state.current = undefined;
            utterance?.onerror?.({ error: 'canceled' });
          },
        },
      });
    },
    { lang, mode },
  );
}

export const spoken = (page: Page) =>
  page.evaluate(() => (window as unknown as Host).otSpeech.spoken);

export const cancels = (page: Page) =>
  page.evaluate(() => (window as unknown as Host).otSpeech.cancels);

export const setSpeechMode = (page: Page, mode: SpeechMode) =>
  page.evaluate((mode) => ((window as unknown as Host).otSpeech.mode = mode), mode);
