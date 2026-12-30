// Only the `--mode e2e` build imports this file (main.ts).
import { mount } from 'svelte';
import E2eHarness from './E2eHarness.svelte';

/** Shows the unit headers and the path of word tiles in place of the app. */
export function mountPathHarness(): void {
  document.getElementById('app')?.setAttribute('hidden', '');
  mount(E2eHarness, { target: document.body });
}
