/**
 * Plays the audio of one item. True if it played.
 *
 * The app cannot play audio yet: the device voice is bead OtherTongue-6l7.158. Until then every
 * call fails. In an `e2e` build only, a test can set `window.otPlay` to act as the voice.
 */
export async function playItem(ref: string): Promise<boolean> {
  if (import.meta.env.MODE === 'e2e') return window.otPlay?.(ref) ?? false;
  return false;
}
