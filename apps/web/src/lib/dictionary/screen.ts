/** The lazy chunk of the dictionary screens. */
export { clear } from './data';
export { default as Page } from './DictionaryPage.svelte';

// The index code loads with the screens, so that a new version of the app cannot remove it from
// under an open page.
void import('./engine').catch(() => {});
// The parts of an entry page are a lazy chunk too. The screens keep it, for the same reason.
void import('./EntryBody.svelte').catch(() => {});
// The word list is a lazy chunk of its own, with the same rule.
void import('./WordList.svelte').catch(() => {});
