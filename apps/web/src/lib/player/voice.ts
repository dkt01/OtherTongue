/** Whether the device has a Telugu voice (ADR-0006 D9, rule 1). */

/** The first subtag is exactly `te`. `tet` is Tetum. Some Android builds write `te_IN`. */
export function isTeluguVoice(voice: { lang: string }): boolean {
  return voice.lang.split(/[-_]/)[0]?.toLowerCase() === 'te';
}

/**
 * The app uses the device voice if the device has a Telugu one and the learner did not answer "No"
 * to the voice check (docs/specs/spaced-repetition.md section 6, step 4).
 */
export function usableVoice(found: boolean, check: { answer: string } | null): boolean {
  return found && check?.answer !== 'no';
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
