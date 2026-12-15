/** Whether the device has a Telugu voice (ADR-0006 D9, rule 1), and the voice check (rule 3). */
import type { VoiceCheck } from '../settings/definitions';

/** The first subtag is exactly `te`. `tet` is Tetum. Some Android builds write `te_IN`. */
export function isTeluguVoice(voice: { lang: string }): boolean {
  return voice.lang.split(/[-_]/)[0]?.toLowerCase() === 'te';
}

/**
 * The Telugu voices, best first: a voice on the device (it works offline), then an Indian one,
 * then the browser default. A voice of another language is never in the result.
 */
export function teluguVoices<
  V extends Pick<SpeechSynthesisVoice, 'lang' | 'localService' | 'default'>,
>(voices: readonly V[]): V[] {
  const rank = (v: V) =>
    (v.localService ? 4 : 0) + (/[-_]IN/i.test(v.lang) ? 2 : 0) + (v.default ? 1 : 0);
  return voices.filter(isTeluguVoice).sort((a, b) => rank(b) - rank(a));
}

/** The Telugu voice that the app uses. */
export function pickTeluguVoice(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | undefined {
  return teluguVoices(voices)[0];
}

/** Some browsers send no event at all. Without a time limit a play would wait forever. */
export const START_TIMEOUT_MS = 8_000;
export const END_TIMEOUT_MS = 30_000;

/**
 * True if the learner must still answer "Did you hear Telugu?" for this voice. "I cannot hear
 * audio" is about the learner, not the voice, so it holds for every voice.
 */
export function needsVoiceCheck(check: VoiceCheck | null, voiceURI: string): boolean {
  return check?.answer !== 'cannot-hear' && check?.voiceURI !== voiceURI;
}

/** True if the learner said that this voice did not speak Telugu. */
export function voiceRejected(check: VoiceCheck | null, voiceURI: string): boolean {
  return check?.answer === 'no' && check.voiceURI === voiceURI;
}

/**
 * The app uses the device voice if the device has a Telugu one and the learner did not answer "No"
 * for that voice (docs/specs/spaced-repetition.md section 6, step 4). The home screen and the
 * lesson player both ask here. `voiceURI` is null if the device has no Telugu voice.
 */
export function usableVoice(voiceURI: string | null, check: VoiceCheck | null): boolean {
  return voiceURI !== null && !voiceRejected(check, voiceURI);
}

export const VOICE_LIST_TIMEOUT_MS = 2000;

type Synth = Pick<SpeechSynthesis, 'getVoices' | 'addEventListener' | 'removeEventListener'>;

/**
 * Many browsers give an empty voice list until `voiceschanged`. This waits for the list before it
 * answers. A device that never sends a list has no Telugu voice.
 */
export function findTeluguVoice(
  synth: Synth | undefined,
  timeoutMs = VOICE_LIST_TIMEOUT_MS,
): Promise<boolean> {
  if (!synth) return Promise.resolve(false);
  const now = synth.getVoices();
  if (now.length > 0) return Promise.resolve(now.some(isTeluguVoice));
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', onChange);
      resolve(synth.getVoices().some(isTeluguVoice));
    };
    const onChange = () => {
      if (synth.getVoices().length > 0) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    synth.addEventListener('voiceschanged', onChange);
  });
}

/**
 * True on an iPhone, iPad or iPod. Silent Mode there can mute the device voice while every speech
 * event reports success, so the app cannot detect it (OtherTongue-m29i). An iPad can send a Mac
 * user agent, so a Mac with a touch screen counts too.
 */
export function isIosDevice(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): boolean {
  return (
    /\b(iPhone|iPad|iPod)\b/.test(nav.userAgent) ||
    (/\bMacintosh\b/.test(nav.userAgent) && nav.maxTouchPoints > 1)
  );
}
