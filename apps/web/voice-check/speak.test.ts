import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { END_TIMEOUT_MS, OUTCOME, START_TIMEOUT_MS, heldCount, speak } from './speak';

class Utterance {
  voice: unknown = null;
  lang = '';
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(readonly text: string) {}
}

const telugu = { name: 'T', lang: 'te-IN' } as SpeechSynthesisVoice;
let spoken: Utterance[];
const cancel = vi.fn();
const synth = {
  speak: (u: Utterance) => spoken.push(u),
  cancel,
} as unknown as SpeechSynthesis;

beforeEach(() => {
  spoken = [];
  cancel.mockClear();
  vi.useFakeTimers();
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('speak', () => {
  it('holds each utterance until it ends, then lets it go', async () => {
    const speaking = speak(synth, telugu, 'అమ్మ');
    expect(heldCount()).toBe(1);
    spoken[0]?.onstart?.();
    expect(heldCount()).toBe(1);
    spoken[0]?.onend?.();
    await speaking.done;
    expect(heldCount()).toBe(0);
  });

  it('lets go of an utterance after an error, a stop and a time-out', async () => {
    const failed = speak(synth, telugu, 'అ');
    spoken[0]?.onerror?.({ error: 'network' });
    await failed.done;
    const stopped = speak(synth, telugu, 'ఆ');
    expect(heldCount()).toBe(1);
    stopped.stop();
    await stopped.done;
    const silent = speak(synth, telugu, 'ఇ');
    vi.advanceTimersByTime(START_TIMEOUT_MS);
    await silent.done;
    expect(heldCount()).toBe(0);
  });

  it('lets go of an utterance when the browser throws on speak', async () => {
    const throwing = {
      speak: () => {
        throw new Error('boom');
      },
      cancel,
    } as unknown as SpeechSynthesis;
    await speak(throwing, telugu, 'అ').done;
    expect(heldCount()).toBe(0);
  });

  it('refuses a voice of another language and speaks nothing', () => {
    const english = { name: 'E', lang: 'en-IN' } as SpeechSynthesisVoice;
    expect(() => speak(synth, english, 'అమ్మ')).toThrow('Not a Telugu voice');
    expect(spoken).toEqual([]);
  });

  it('sets the voice and its language on the utterance', async () => {
    const speaking = speak(synth, telugu, 'అమ్మ');
    expect(spoken[0]).toMatchObject({ text: 'అమ్మ', voice: telugu, lang: 'te-IN' });
    spoken[0]?.onstart?.();
    vi.advanceTimersByTime(1_200);
    spoken[0]?.onend?.();
    await expect(speaking.done).resolves.toBe(OUTCOME.spoke);
    expect(speaking.durationMs()).toBe(1_200);
  });

  it('reports an end with no start', async () => {
    const speaking = speak(synth, telugu, 'అ');
    spoken[0]?.onend?.();
    await expect(speaking.done).resolves.toBe(OUTCOME.noStart);
    expect(speaking.durationMs()).toBeUndefined();
  });

  it('reports the error of the browser', async () => {
    const speaking = speak(synth, telugu, 'అ');
    spoken[0]?.onerror?.({ error: 'network' });
    await expect(speaking.done).resolves.toBe('error: network');
  });

  it('gives up when the browser sends no event', async () => {
    const speaking = speak(synth, telugu, 'అ');
    vi.advanceTimersByTime(START_TIMEOUT_MS);
    await expect(speaking.done).resolves.toBe(OUTCOME.noResponse);
    expect(cancel).toHaveBeenCalled();
  });

  it('gives up when the speech never ends', async () => {
    const speaking = speak(synth, telugu, 'అ');
    spoken[0]?.onstart?.();
    vi.advanceTimersByTime(END_TIMEOUT_MS);
    await expect(speaking.done).resolves.toBe(OUTCOME.noEnd);
  });

  it('reports a stop, also when the browser then reports an error', async () => {
    const speaking = speak(synth, telugu, 'అ');
    speaking.stop();
    spoken[0]?.onerror?.({ error: 'canceled' });
    await expect(speaking.done).resolves.toBe(OUTCOME.stopped);
  });
});
