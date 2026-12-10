import { afterEach, describe, expect, it, vi } from 'vitest';

import { findTeluguVoice, isTeluguVoice } from './voice';

describe('isTeluguVoice', () => {
  it.each(['te', 'te-IN', 'TE-in', 'te_IN'])('accepts %s', (lang) => {
    expect(isTeluguVoice({ lang })).toBe(true);
  });
  it.each(['tet', 'tet-TL', 'tel', 'tel-IND', 'telugu', 'te1', 'ta-IN', 'en-IN', 'en-te', ''])(
    'rejects %j',
    (lang) => {
      expect(isTeluguVoice({ lang })).toBe(false);
    },
  );
});

/** A voice list that is empty until `load`. */
function synth() {
  let voices: SpeechSynthesisVoice[] = [];
  const listeners = new Set<() => void>();
  return {
    getVoices: () => voices,
    addEventListener: (_: string, fn: unknown) => listeners.add(fn as () => void),
    removeEventListener: (_: string, fn: unknown) => listeners.delete(fn as () => void),
    load(...langs: string[]) {
      voices = langs.map((lang) => ({ lang }) as SpeechSynthesisVoice);
      for (const fn of [...listeners]) fn();
    },
    listeners,
  };
}

describe('findTeluguVoice', () => {
  afterEach(() => vi.useRealTimers());

  it('waits for the voice list before it answers', async () => {
    const device = synth();
    const found = findTeluguVoice(device);
    device.load('en-US', 'te-IN');
    await expect(found).resolves.toBe(true);
    expect(device.listeners.size).toBe(0);
  });

  it('answers at once when the list is there', async () => {
    const device = synth();
    device.load('en-US');
    await expect(findTeluguVoice(device)).resolves.toBe(false);
  });

  it('says no when no list comes', async () => {
    vi.useFakeTimers();
    const found = findTeluguVoice(synth(), 50);
    await vi.advanceTimersByTimeAsync(50);
    await expect(found).resolves.toBe(false);
  });

  it('says no with no speech support', async () => {
    await expect(findTeluguVoice(undefined)).resolves.toBe(false);
  });
});
