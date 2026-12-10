import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { playItem } from './playback';
import { speak } from './speech';
import { END_TIMEOUT_MS, START_TIMEOUT_MS } from './voice';

class Utterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = '';
  rate = 1;
  onstart?: () => void;
  onend?: () => void;
  onerror?: (event: { error: string }) => void;
  constructor(public text: string) {}
}

const voice = (lang: string) =>
  ({ lang, voiceURI: lang, localService: true, default: false }) as SpeechSynthesisVoice;

/** A mocked `speechSynthesis`. */
function device(...langs: string[]) {
  const synth = {
    voices: langs.map(voice),
    said: [] as Utterance[],
    getVoices: () => synth.voices,
    speak: vi.fn((utterance: Utterance) => synth.said.push(utterance)),
    cancel: vi.fn(),
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  return synth;
}

describe('speak', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(async () => {
    // Ends a text that a test left open.
    await vi.advanceTimersByTimeAsync(END_TIMEOUT_MS);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('speaks the script of an item with the Telugu voice, and ends as played', async () => {
    const synth = device('en-US', 'te-IN');
    const playback = playItem({ ref: 'te-amma', script: 'అమ్మ' }, 0.75);
    const [said] = synth.said;
    expect(said).toMatchObject({ text: 'అమ్మ', lang: 'te-IN', rate: 0.75 });
    expect(said!.voice?.lang).toBe('te-IN');
    said!.onstart!();
    said!.onend!();
    await expect(playback.done).resolves.toBe('played');
  });

  it('never speaks without a Telugu voice', async () => {
    const synth = device('en-US', 'hi-IN', 'tet-TL');
    await expect(speak('అమ్మ').done).resolves.toBe('failed');
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('reads the voice list again at each press', async () => {
    const synth = device('te-IN');
    speak('అమ్మ').stop();
    synth.voices = [voice('en-US')];
    await expect(speak('అమ్మ').done).resolves.toBe('failed');
    expect(synth.speak).toHaveBeenCalledOnce();
  });

  it('fails with no speech support', async () => {
    vi.stubGlobal('speechSynthesis', undefined);
    await expect(speak('అమ్మ').done).resolves.toBe('failed');
  });

  it.each([
    ['synthesis-failed', 'failed'],
    ['network', 'failed'],
    ['interrupted', 'stopped'],
    ['canceled', 'stopped'],
  ])('ends an "%s" error as %s', async (error, result) => {
    const synth = device('te-IN');
    const playback = speak('అమ్మ');
    synth.said[0]!.onerror!({ error });
    await expect(playback.done).resolves.toBe(result);
  });

  it('fails when the browser throws', async () => {
    const synth = device('te-IN');
    synth.speak.mockImplementation(() => {
      throw new Error('no');
    });
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    await expect(speak('అమ్మ').done).resolves.toBe('failed');
  });

  it('stops, and an end event that comes later changes nothing', async () => {
    const synth = device('te-IN');
    const playback = speak('అమ్మ');
    playback.stop();
    synth.said[0]!.onend!();
    expect(synth.cancel).toHaveBeenCalledOnce();
    await expect(playback.done).resolves.toBe('stopped');
  });

  it('stops the earlier text, and the earlier handle cannot stop the new one', async () => {
    const synth = device('te-IN');
    const first = speak('అమ్మ');
    speak('అక్క');
    await expect(first.done).resolves.toBe('stopped');
    first.stop();
    expect(synth.cancel).toHaveBeenCalledOnce();
  });

  it('fails when the voice never starts', async () => {
    device('te-IN');
    const playback = speak('అమ్మ');
    await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
    await expect(playback.done).resolves.toBe('failed');
  });

  it('counts a voice that starts and never ends as stopped, not as failed', async () => {
    const synth = device('te-IN');
    const playback = speak('అమ్మ');
    synth.said[0]!.onstart!();
    await vi.advanceTimersByTimeAsync(END_TIMEOUT_MS);
    await expect(playback.done).resolves.toBe('stopped');
    expect(synth.cancel).toHaveBeenCalledOnce();
  });
});

// Real timers: the garbage collector needs a real new task.
describe('speak and the garbage collector', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the utterance until the end, so that the browser cannot drop it', async () => {
    setFlagsFromString('--expose-gc');
    const collectGarbage = runInNewContext('gc') as () => void;
    let spoken: WeakRef<Utterance> | undefined;
    // Not `device()`: that mock keeps each utterance, which hides the problem.
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [voice('te-IN')],
      speak: (utterance: Utterance) => (spoken = new WeakRef(utterance)),
      cancel: () => {},
    });
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);

    const playback = speak('అమ్మ');
    // A `WeakRef` holds its target until the current task ends.
    await new Promise((resolve) => setTimeout(resolve));
    collectGarbage();

    const kept = spoken!.deref();
    expect(kept).toBeDefined();
    kept!.onend!();
    await expect(playback.done).resolves.toBe('played');
  });
});
