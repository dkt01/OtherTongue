// Loaded only when VITE_PLAYGROUND is "true" (main.ts). It shows the keyboard playground in place of the app.
import { mount } from 'svelte';
import Playground from './Playground.svelte';

export const PLAYGROUND_HASH = '#/dev/keyboard';

export function mountPlayground(target: HTMLElement) {
  return mount(Playground, { target });
}
