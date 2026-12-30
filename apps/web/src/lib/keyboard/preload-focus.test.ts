// A focus before the idle time starts the load (keyboard spec section 9, rule 2). This is a separate
// file from preload.test.ts, because the mock factory runs only once for each module registry.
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

describe('keyboardTarget preload on focus', () => {
  it('loads the panel on focusin when the idle task has not run', async () => {
    const idle: (() => void)[] = [];
    vi.stubGlobal('requestIdleCallback', (task: () => void) => idle.push(task));
    const controller = new KeyboardController({});
    const field = document.body.appendChild(document.createElement('input'));
    const cleanup = keyboardTarget({ lang: 'te' }, controller)(field);

    expect(idle).toHaveLength(1);
    expect(loaded.panel).toBe(false);
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await vi.waitFor(() => expect(loaded.panel).toBe(true));

    cleanup();
    controller.destroy();
  });
});
