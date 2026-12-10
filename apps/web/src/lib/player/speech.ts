/**
 * Speaks Telugu text with the device voice (ADR-0006 D9, ADR-0012 section 6). Only one text
 * speaks at a time. It needs no network when the voice is on the device.
 */
import { pickTeluguVoice } from './voice';

/**
 * `played`: the voice reached the end of the text. `stopped`: the app or another press stopped it.
 * `failed`: the device did not speak it.
 */
export type PlayResult = 'played' | 'stopped' | 'failed';

export interface Playback {
  done: Promise<PlayResult>;
  /** Does nothing after the playback ended, so it never stops a later one. */
  stop(): void;
}

export const SLOW_RATE = 0.75;
/** Some browsers send no event at all. Without a time limit the control would wait forever. */
export const START_TIMEOUT_MS = 8_000;
export const END_TIMEOUT_MS = 30_000;

let current: Playback | undefined;

export function speak(text: string, rate = 1): Playback {
  current?.stop();
  const synth = window.speechSynthesis;
  // Read the list at each press: the learner can remove a voice while the app is open. With no
  // Telugu voice, nothing is spoken. Telugu text never goes to a voice of another language.
  const voice = synth && pickTeluguVoice(synth.getVoices());
  if (!voice) return { done: Promise.resolve('failed'), stop: () => {} };

  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resolve: (result: PlayResult) => void = () => {};
  const done = new Promise<PlayResult>((r) => (resolve = r));
  const finish = (result: PlayResult) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (current === playback) current = undefined;
    resolve(result);
  };
  const playback: Playback = {
    done,
    stop() {
      if (finished) return;
      // First, so that the events that `cancel` sends change nothing.
      finish('stopped');
      synth.cancel();
    },
  };
  const limit = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      finish('failed');
      synth.cancel();
    }, ms);
  };

  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    utterance.onstart = () => {
      if (!finished) limit(END_TIMEOUT_MS);
    };
    utterance.onend = () => finish('played');
    utterance.onerror = (event) => {
      // Another page or the system can take the voice away. That is not a broken voice.
      finish(event.error === 'interrupted' || event.error === 'canceled' ? 'stopped' : 'failed');
    };
    current = playback;
    limit(START_TIMEOUT_MS);
    synth.speak(utterance);
  } catch (error) {
    console.warn('lesson player: speech failed', error);
    finish('failed');
  }
  return playback;
}
