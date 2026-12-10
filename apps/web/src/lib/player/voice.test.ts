import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  findTeluguVoice,
  isTeluguVoice,
  needsVoiceCheck,
  pickTeluguVoice,
  usableVoice,
  voiceRejected,
} from './voice';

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

describe('pickTeluguVoice', () => {
  const voice = (lang: string, localService = true) =>
    ({ lang, localService, default: false }) as SpeechSynthesisVoice;

  it('never picks a voice of another language', () => {
    expect(pickTeluguVoice([voice('en-IN'), voice('tet-TL')])).toBeUndefined();
  });

  it('prefers a voice on the device, because it works offline', () => {
    const local = voice('te');
    expect(pickTeluguVoice([voice('te-IN', false), local])).toBe(local);
  });

  it('prefers an Indian voice', () => {
    const indian = voice('te_IN');
    expect(pickTeluguVoice([voice('te'), indian])).toBe(indian);
  });
});

describe('the voice check', () => {
  it('is needed until the learner answers for this voice', () => {
    expect(needsVoiceCheck(null, 'a')).toBe(true);
    expect(needsVoiceCheck({ voiceURI: 'a', answer: 'yes' }, 'a')).toBe(false);
    expect(needsVoiceCheck({ voiceURI: 'a', answer: 'no' }, 'a')).toBe(false);
    expect(needsVoiceCheck({ voiceURI: 'a', answer: 'yes' }, 'b')).toBe(true);
  });

  it('is not asked again after "I cannot hear audio"', () => {
    expect(needsVoiceCheck({ voiceURI: 'a', answer: 'cannot-hear' }, 'b')).toBe(false);
  });

  it('rejects only the voice that got "No"', () => {
    expect(voiceRejected({ voiceURI: 'a', answer: 'no' }, 'a')).toBe(true);
    expect(voiceRejected({ voiceURI: 'a', answer: 'no' }, 'b')).toBe(false);
    expect(voiceRejected({ voiceURI: 'a', answer: 'cannot-hear' }, 'a')).toBe(false);
    expect(voiceRejected(null, 'a')).toBe(false);
  });

  it('leaves every other voice usable, and no voice is never usable', () => {
    expect(usableVoice('a', null)).toBe(true);
    expect(usableVoice('a', { voiceURI: 'a', answer: 'no' })).toBe(false);
    expect(usableVoice('b', { voiceURI: 'a', answer: 'no' })).toBe(true);
    expect(usableVoice('a', { voiceURI: 'a', answer: 'cannot-hear' })).toBe(true);
    expect(usableVoice(null, null)).toBe(false);
  });
});
