/**
 * Speaks Telugu text with the device voice (ADR-0006 D9, ADR-0012 section 6). Only one text
 * speaks at a time. It needs no network when the voice is on the device.
 */
import { END_TIMEOUT_MS, pickTeluguVoice, START_TIMEOUT_MS } from './voice';

/**
 * `played`: the voice reached the end of the text. `stopped`: the app or another press stopped it,
 * or the voice started and the browser never reported the end. `failed`: the device did not speak it.
 */
export type PlayResult = 'played' | 'stopped' | 'failed';

export interface Playback {
  done: Promise<PlayResult>;
  /** Does nothing after the playback ended, so it never stops a later one. */
  stop(): void;
}

export const SLOW_RATE = 0.75;
let current: Playback | undefined;

/**
 * The utterances that are speaking. Chromium can garbage-collect an utterance that no script
 * references while it still speaks, and then its `end` event never comes
 * (https://crbug.com/509488). So each one stays here until its playback finishes.
 */
const speaking = new Set<SpeechSynthesisUtterance>();

export function speak(text: string, rate = 1): Playback {
  current?.stop();
  const synth = window.speechSynthesis;
  // Read the list at each press: the learner can remove a voice while the app is open. With no
  // Telugu voice, nothing is spoken. Telugu text never goes to a voice of another language.
  const voice = synth && pickTeluguVoice(synth.getVoices());
  if (!voice) return { done: Promise.resolve('failed'), stop: () => {} };

  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let utterance: SpeechSynthesisUtterance | undefined;
  let resolve: (result: PlayResult) => void = () => {};
  const done = new Promise<PlayResult>((r) => (resolve = r));
  const finish = (result: PlayResult) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (utterance) speaking.delete(utterance);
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
  const limit = (ms: number, result: PlayResult) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      finish(result);
      synth.cancel();
    }, ms);
  };

  try {
    utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    utterance.onstart = () => {
      // The learner heard the voice, so a missing `end` event is not a failure. It is not a
      // finished listen either.
      if (!finished) limit(END_TIMEOUT_MS, 'stopped');
    };
    // Also with no `start` event, which some browsers skip. The voice check page reports that case
    // apart, because it records what the browser does.
    utterance.onend = () => finish('played');
    utterance.onerror = (event) => {
      // Another page or the system can take the voice away. That is not a broken voice.
      finish(event.error === 'interrupted' || event.error === 'canceled' ? 'stopped' : 'failed');
    };
    current = playback;
    limit(START_TIMEOUT_MS, 'failed');
    speaking.add(utterance);
    synth.speak(utterance);
  } catch (error) {
    console.warn('lesson player: speech failed', error);
    finish('failed');
  }
  return playback;
}
