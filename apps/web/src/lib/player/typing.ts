/** The text of the typing quiz item (ADR-0010 section 5, rule 14). It has no feedback logic of its own: it reuses `recall.ts`. */
import { hasTelugu } from '@othertongue/lang-te/text';

export const TYPING_LABEL = 'Your answer in Telugu letters';
export const TYPING_HINT = 'Use the Telugu keys on the screen, or the keyboard of your device.';
/** After `wrong-script`: the answer has no score, and the learner types again. */
export const TYPING_SCRIPT_ONLY =
  "This step takes Telugu letters only. Use the Telugu keys on the screen, or your device's Telugu keyboard.";

export const TYPING_SCRIPT_REASON = 'This step takes Telugu letters only.';

/** An empty field is Telugu, because the learner will type Telugu. Other text says what it is. */
export function typingLang(text: string): 'te' | 'te-Latn' {
  return text === '' || hasTelugu(text) ? 'te' : 'te-Latn';
}
