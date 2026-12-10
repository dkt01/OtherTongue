import type { ItemView } from './items';
import { speak, type Playback } from './speech';

export type { Playback, PlayResult } from './speech';

/**
 * Plays the audio of one item. Alpha 0 has no pack clips, so the device voice speaks the script
 * (ADR-0012 section 6, rule 2). Bead OtherTongue-6l7.53 adds the clips here, found by `ref`.
 *
 * Call it directly from a press: iOS speaks only after a user gesture.
 */
export function playItem(item: Pick<ItemView, 'ref' | 'script'>, rate = 1): Playback {
  return speak(item.script, rate);
}
