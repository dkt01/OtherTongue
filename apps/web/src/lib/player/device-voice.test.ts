// The voice check (ADR-0006 D9, rule 3) with a mocked `speechSynthesis`.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createSettingsStore } from '../settings/settings.svelte';
import { createDeviceVoice, TEST_WORD } from './device-voice.svelte';

function device(...voiceURIs: string[]) {
  const synth = {
    voices: voiceURIs.map(
      (voiceURI) =>
        ({ lang: 'te-IN', voiceURI, localService: true, default: false }) as SpeechSynthesisVoice,
    ),
    said: [] as { text: string; onerror?: (e: { error: string }) => void }[],
    getVoices: () => synth.voices,
    speak: (utterance: { text: string }) => synth.said.push(utterance),
    cancel: vi.fn(),
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(public text: string) {}
    },
  );
  return synth;
}

let database = 0;
async function setup(synth = device('one')) {
  const settings = createSettingsStore(`voice-test-${++database}`);
  await settings.ready;
  const voice = createDeviceVoice(settings);
  voice.load(true);
  return { synth, settings, voice };
}

const button = document.createElement('button');

describe('createDeviceVoice', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has no voice before the list loads, or with no Telugu voice', async () => {
    const { voice } = await setup(device());
    expect(voice.hasVoice).toBe(false);
    expect(voice.available).toBe(false);
    expect(voice.ask(button)).toBe(false);
  });

  it('asks on the first press, and speaks the test word', async () => {
    const { synth, voice } = await setup();
    expect(voice.ask(button)).toBe(true);
    expect(voice.checking).toBe(true);
    expect(synth.said.map((u) => u.text)).toEqual([TEST_WORD.script]);
  });

  it('saves "Yes" for the voice, gives back the button and does not ask again', async () => {
    const { settings, voice } = await setup();
    voice.ask(button);
    expect(voice.answer('yes')).toBe(button);
    expect(voice.checking).toBe(false);
    expect(settings.get('voiceCheck')).toEqual({ voiceURI: 'one', answer: 'yes' });
    expect(voice.ask(button)).toBe(false);
    expect(voice.available).toBe(true);
  });

  it('hides the voice after "No", until the device has another voice', async () => {
    const { synth, voice } = await setup();
    voice.ask(button);
    voice.answer('no');
    expect(voice.rejected).toBe(true);
    expect(voice.hasVoice).toBe(false);

    synth.voices = device('two').voices;
    voice.load(true);
    expect(voice.hasVoice).toBe(true);
    expect(voice.ask(button)).toBe(true);
  });

  it('asks again for a voice that was not checked', async () => {
    const { settings, voice } = await setup();
    await settings.set('voiceCheck', { voiceURI: 'other', answer: 'yes' });
    expect(voice.ask(button)).toBe(true);
  });

  it('does not ask again after "I cannot hear audio", for any voice', async () => {
    const { settings, voice } = await setup();
    await settings.set('voiceCheck', { voiceURI: 'other', answer: 'cannot-hear' });
    expect(voice.ask(button)).toBe(false);
  });

  it('asks again after a close with no answer', async () => {
    const { synth, settings, voice } = await setup();
    voice.ask(button);
    expect(voice.close()).toBe(button);
    expect(synth.cancel).toHaveBeenCalled();
    expect(settings.get('voiceCheck')).toBeNull();
    expect(voice.ask(button)).toBe(true);
  });

  it('says when the test word does not play', async () => {
    const { synth, voice } = await setup();
    voice.ask(button);
    synth.said[0]!.onerror!({ error: 'synthesis-failed' });
    await vi.waitFor(() => expect(voice.testFailed).toBe(true));
    voice.close();
  });

  it('shows no play button while "Sound steps" is off', async () => {
    const { settings, voice } = await setup();
    await settings.set('soundSteps', false);
    expect(voice.available).toBe(false);
    expect(voice.hasVoice).toBe(true);
  });
});
