/**
 * The device voice of one lesson: whether play buttons show, the "Slow" switch and the voice check
 * (ADR-0006 D9, rule 3). The player makes it, and the play buttons get it from the context.
 */
import { getContext, setContext } from 'svelte';
import type { VoiceCheck } from '../settings/definitions';
import type { SettingsStore } from '../settings/settings.svelte';
import { playItem, type Playback } from './playback';
import { needsVoiceCheck, pickTeluguVoice, voiceRejected } from './voice';

/** The word of the voice check: "namaskaram", hello. It is spoken, never shown. */
export const TEST_WORD = { ref: 'te-namaskaram', script: 'నమస్కారం' };

const KEY = Symbol('device-voice');

const currentVoice = () => pickTeluguVoice(window.speechSynthesis?.getVoices() ?? []);

export function createDeviceVoice(settings: SettingsStore) {
  let voiceURI = $state<string | null>(null);
  let slow = $state(false);
  /** The button that opened the voice check. Null while the check is closed. */
  let opener = $state.raw<HTMLElement | null>(null);
  let testFailed = $state(false);
  let test: Playback | undefined;

  const rejected = () => voiceURI !== null && voiceRejected(settings.get('voiceCheck'), voiceURI);
  const hasVoice = () => voiceURI !== null && !rejected();

  function playTest() {
    testFailed = false;
    const playback = playItem(TEST_WORD);
    test = playback;
    void playback.done.then((result) => {
      if (test === playback) testFailed = result === 'failed';
    });
  }

  /** Closes the voice check and gives back the button that opened it. */
  function close(): HTMLElement | null {
    test?.stop();
    test = undefined;
    const button = opener;
    opener = null;
    return button;
  }

  return {
    /** Call when the voice list is there. */
    load(found: boolean) {
      voiceURI = found ? (currentVoice()?.voiceURI ?? null) : null;
    },
    /** The device has a Telugu voice, and the voice check did not say "No". */
    get hasVoice() {
      return hasVoice();
    },
    /** The learner said that the voice did not speak Telugu. */
    get rejected() {
      return rejected();
    },
    /** Play buttons show. */
    get available() {
      return settings.get('soundSteps') && hasVoice();
    },
    get slow() {
      return slow;
    },
    toggleSlow() {
      slow = !slow;
    },
    get checking() {
      return opener !== null;
    },
    get testFailed() {
      return testFailed;
    },
    /**
     * A press on a play button. For a voice that is not checked yet, it speaks the test word,
     * opens the check and returns true. It must run directly in the press (iOS).
     */
    ask(button: HTMLElement): boolean {
      const uri = currentVoice()?.voiceURI;
      // With no voice now, the press goes on and reports a playback failure.
      if (uri === undefined) return false;
      voiceURI = uri;
      if (!needsVoiceCheck(settings.get('voiceCheck'), uri)) return false;
      opener = button;
      playTest();
      return true;
    },
    playTest,
    answer(answer: VoiceCheck['answer']): HTMLElement | null {
      if (voiceURI !== null) void settings.set('voiceCheck', { voiceURI, answer });
      return close();
    },
    close,
  };
}

export type DeviceVoice = ReturnType<typeof createDeviceVoice>;

export function setDeviceVoice(voice: DeviceVoice): void {
  setContext(KEY, voice);
}

export function getDeviceVoice(): DeviceVoice {
  return getContext<DeviceVoice>(KEY);
}
