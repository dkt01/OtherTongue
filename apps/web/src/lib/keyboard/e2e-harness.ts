// Only the `--mode e2e` build imports this file (main.ts).
import { mount } from 'svelte';
import { fakeLanguage } from '../../test/keyboard-fixtures';
import E2eHarness from './E2eHarness.svelte';
import { keyboardLanguages } from './languages';

export function mountKeyboardHarness(): void {
  keyboardLanguages.te = async () => fakeLanguage;
  mount(E2eHarness, { target: document.body });
}
