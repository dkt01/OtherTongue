/** The lazy chunk of the dictionary screens. */
export { clear } from './data';
export { default as Page } from './DictionaryPage.svelte';

// The index code loads with the screens, so that a new version of the app cannot remove it from
// under an open page.
void import('./engine').catch(() => {});
