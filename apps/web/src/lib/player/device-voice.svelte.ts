/**
 * The device voice of one lesson: whether play buttons show, the "Slow" switch and the voice check
 * (ADR-0006 D9, rule 3). The player makes it, and the play buttons get it from the context.
 */
import { getContext, setContext } from 'svelte';
import type { VoiceCheck } from '../settings/definitions';
import type { SettingsStore } from '../settings/settings.svelte';
import type { ItemView } from './items';
import { playItem, type Playback } from './playback';
import { needsVoiceCheck, pickTeluguVoice, usableVoice, voiceRejected } from './voice';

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
  /** The learner took back "No", and the app did not ask again yet. */
  let recheck = $state(false);
  let test: Playback | undefined;

  const rejected = () => voiceURI !== null && voiceRejected(settings.get('voiceCheck'), voiceURI);
  const hasVoice = () => usableVoice(voiceURI, settings.get('voiceCheck'));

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

  /**
   * Takes the Telugu voice that the device has now. A list with no Telugu voice changes nothing:
   * a press reads the list again and reports the failure.
   */
  function load() {
    // Not during the check: the answer is about the voice that spoke the test word.
    if (opener) return;
    voiceURI = currentVoice()?.voiceURI ?? voiceURI;
  }

  // Some browsers send the list late, after the lesson opened.
  const synth = window.speechSynthesis;
  synth?.addEventListener?.('voiceschanged', load);

  return {
    /** Call when the voice list is there. */
    load,
    /** The device has a Telugu voice, and the voice check did not say "No". */
    get hasVoice() {
      return hasVoice();
    },
    /** The learner said that the voice did not speak Telugu. */
    get rejected() {
      return rejected();
    },
    /** Device voice controls show. */
    get available() {
      return settings.get('soundSteps') && hasVoice();
    },
    /** A play button for this item shows: sound is on, and it has a clip or the voice can speak. */
    canPlay(item: Pick<ItemView, 'clip'>): boolean {
      return settings.get('soundSteps') && (!!item.clip || hasVoice());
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
      recheck = false;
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
    /** Takes back "No" and "I cannot hear audio", so that the next press asks again. */
    checkAgain() {
      const answer = settings.get('voiceCheck')?.answer;
      if (answer === undefined || answer === 'yes') return;
      recheck = answer === 'no';
      void settings.reset('voiceCheck');
    },
    get recheck() {
      return recheck;
    },
    /** Call when the lesson closes. Stops the test word and stops listening for voices. */
    destroy() {
      close();
      synth?.removeEventListener?.('voiceschanged', load);
    },
  };
}

export type DeviceVoice = ReturnType<typeof createDeviceVoice>;

export function setDeviceVoice(voice: DeviceVoice): void {
  setContext(KEY, voice);
}

export function getDeviceVoice(): DeviceVoice {
  const voice = getContext<DeviceVoice | undefined>(KEY);
  if (!voice) throw new Error('lesson player: no device voice in the context');
  return voice;
}
