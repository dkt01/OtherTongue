// The preload of the keyboard code (keyboard spec section 9, rule 2).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KeyboardController } from './controller.svelte';
import { keyboardTarget } from './keyboardTarget';

const loaded = vi.hoisted(() => ({ panel: false }));
vi.mock('./KeyboardPanel.svelte', () => {
  loaded.panel = true;
  return { default: {} };
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('keyboardTarget preload', () => {
  it('loads the panel when the browser is idle, before any focus', async () => {
    const idle: (() => void)[] = [];
    vi.stubGlobal('requestIdleCallback', (task: () => void) => idle.push(task));
    const controller = new KeyboardController({});
    const field = document.body.appendChild(document.createElement('input'));
    const cleanup = keyboardTarget({ lang: 'te' }, controller)(field);

    expect(idle).toHaveLength(1);
    expect(loaded.panel).toBe(false);
    idle.forEach((task) => task());
    await vi.waitFor(() => expect(loaded.panel).toBe(true));

    cleanup();
    controller.destroy();
  });
});
