/**
 * UI message catalog (keyboard spec section 8.1). v1 has English only.
 *
 * Do not import it from a module of the app shell. If the app shell and a lazy chunk both import
 * this file, Vite puts it in the initial chunk.
 */

export const keyboardText = {
  panel: 'Telugu keyboard',
  toggle: 'Telugu keys',
  vowels: 'Vowels',
  consonants: 'Consonants',
  vowelSigns: 'Vowel signs',
  space: 'Space',
  backspace: 'Backspace',
  hide: 'Hide keyboard',
  hint: 'Alt+Down: Telugu keys',
  hintMac: 'Option+Down: Telugu keys',
  signsHidden: 'vowel signs hidden',
  notAvailable: 'not available here',
  nothingToDelete: 'nothing to delete',
  finishWord: 'Finish the word in your system keyboard first',
  loadFailed: 'We could not load the keyboard. Reload the page to try again.',
  deleted: (name: string) => `deleted ${name}`,
  deletedCharacter: 'deleted character',
  deletedCharacters: (count: number) => `deleted ${count} character${count === 1 ? '' : 's'}`,
};
