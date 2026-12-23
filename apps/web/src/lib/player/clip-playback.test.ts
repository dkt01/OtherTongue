// The pack clip playback: it ends, stops and fails, and only one audio plays at a time.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playClip } from './clip-playback';
import { playItem } from './playback';
import { END_TIMEOUT_MS, START_TIMEOUT_MS } from './voice';

const URL_A = '/packs/te-core/1/audio/a.webm';

class FakeAudio {
  static all: FakeAudio[] = [];
  static play: () => Promise<void> = async () => {};
  ended = false;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preservesPitch = false;
  onplaying?: () => void;
  onended?: () => void;
  onerror?: () => void;
  onpause?: () => void;
  play = vi.fn(() => FakeAudio.play());
  pause = vi.fn(() => this.onpause?.());
  constructor(public src: string) {
    FakeAudio.all.push(this);
  }
  /** The events of a clip that reaches its end, in the order of the HTML standard. */
  finish() {
    this.ended = true;
    this.onpause?.();
    this.onended?.();
  }
}

const last = () => FakeAudio.all.at(-1)!;

beforeEach(() => {
  vi.useFakeTimers();
  FakeAudio.all = [];
  FakeAudio.play = async () => {};
  vi.stubGlobal('Audio', FakeAudio);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('playClip', () => {
  it('plays the URL at once, at the rate, and ends as played', async () => {
    const playback = playClip(URL_A, 0.75);
    expect(last()).toMatchObject({
      src: URL_A,
      playbackRate: 0.75,
      defaultPlaybackRate: 0.75,
      preservesPitch: true,
    });
    expect(last().play).toHaveBeenCalledOnce();
    last().onplaying!();
    last().finish();
    await expect(playback.done).resolves.toBe('played');
    expect(last().pause).not.toHaveBeenCalled();
  });

  it('stops on demand, and a later event changes nothing', async () => {
    const playback = playClip(URL_A);
    playback.stop();
    last().onerror!();
    await expect(playback.done).resolves.toBe('stopped');
    expect(last().pause).toHaveBeenCalled();
  });

  it('counts a pause of the system as stopped', async () => {
    const playback = playClip(URL_A);
    last().onpause!();
    await expect(playback.done).resolves.toBe('stopped');
  });

  it('fails on a media error', async () => {
    const playback = playClip(URL_A);
    last().onerror!();
    await expect(playback.done).resolves.toBe('failed');
  });

  it.each([
    ['NotAllowedError', 'failed'],
    ['AbortError', 'stopped'],
  ])('a refused play with %s is %s', async (name, result) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    FakeAudio.play = () => Promise.reject(Object.assign(new Error('no'), { name }));
    await expect(playClip(URL_A).done).resolves.toBe(result);
  });

  it('fails if the clip never starts', async () => {
    const playback = playClip(URL_A);
    await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
    await expect(playback.done).resolves.toBe('failed');
  });

  it('stops if the clip starts and never ends', async () => {
    const playback = playClip(URL_A);
    last().onplaying!();
    await vi.advanceTimersByTimeAsync(END_TIMEOUT_MS);
    await expect(playback.done).resolves.toBe('stopped');
  });

  it('fails if the browser cannot make an audio element', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('Audio', undefined);
    await expect(playClip(URL_A).done).resolves.toBe('failed');
  });
});

describe('playItem', () => {
  const clip = { url: URL_A, synthetic: true };

  it('plays the clip and never the device voice, and stops the audio before', async () => {
    const speak = vi.fn();
    vi.stubGlobal('speechSynthesis', { speak, getVoices: () => [{ lang: 'te-IN' }] });
    const first = playItem({ script: 'అమ్మ', clip });
    const second = playItem({ script: 'అక్క', clip: { ...clip, url: `${URL_A}2` } });
    await expect(first.done).resolves.toBe('stopped');
    last().finish();
    await expect(second.done).resolves.toBe('played');
    expect(speak).not.toHaveBeenCalled();
  });
});
