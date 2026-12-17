/**
 * Which physical key presses collapse the panel on a touch device (keyboard spec section 5.1,
 * detail of Q10). Only a key that types a character, or starts an IME composition.
 */
export function typesCharacter(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  // The key of an IME composition. Browsers name it "Process".
  if (event.key === 'Process' || event.isComposing) return true;
  // One code point: "a", " " and "క". "Enter", "Tab", "ArrowDown" and "F1" have more.
  return [...event.key].length === 1;
}
