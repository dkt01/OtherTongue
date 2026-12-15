// Only the `--mode e2e` build imports this file (main.ts).
import { mount } from 'svelte';
import E2eHarness from './E2eHarness.svelte';

export function mountKeyboardHarness(): void {
  mount(E2eHarness, { target: document.body });
}
