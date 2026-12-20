import { playClip } from './clip-playback';
import type { ItemView } from './items';
import { speak, type Playback } from './speech';

export type { Playback } from './speech';

let current: Playback | undefined;

/**
 * Plays the audio of one item or of a text made at runtime. A pack clip always wins. With no clip,
 * the device voice speaks the script (ADR-0012 section 6, rule 2). One audio plays at a time.
 *
 * Call it directly from a press: iOS plays and speaks only after a user gesture.
 */
export function playItem(
  item: Pick<ItemView, 'script' | 'clip'> & { ref?: string },
  rate = 1,
): Playback {
  // A `stop` after the end does nothing.
  current?.stop();
  current = item.clip ? playClip(item.clip.url, rate) : speak(item.script, rate);
  return current;
}
