// The preload of the keyboard code (keyboard spec section 9, rule 2).
import { teluguLayout } from '@othertongue/lang-te/keyboard';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KeyboardController } from './controller.svelte';
import { keyboardTarget } from './keyboardTarget';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('keyboardTarget preload', () => {
  it('lays out the key glyphs one time at idle, out of sight', async () => {
    const idle: (() => void)[] = [];
    vi.stubGlobal('requestIdleCallback', (task: () => void) => idle.push(task));
    const append = vi.spyOn(document.body, 'append');
    const controller = new KeyboardController({});
    const cleanups = [1, 2].map(() => {
      const field = document.createElement('input');
      document.body.appendChild(field);
      return keyboardTarget({ lang: 'te' }, controller)(field);
    });

    expect(idle).toHaveLength(2);
    expect(append).not.toHaveBeenCalled();
    idle.forEach((task) => task());
    await vi.waitFor(() => expect(append).toHaveBeenCalled());

    expect(append).toHaveBeenCalledTimes(1);
    const probe = append.mock.calls[0]![0] as HTMLElement;
    expect(probe.textContent).toContain(teluguLayout.pages[0]!.rows[0]![0]!.glyph);
    expect(probe.getAttribute('aria-hidden')).toBe('true');
    expect(probe.style.visibility).toBe('hidden');
    expect(probe.isConnected).toBe(false);

    cleanups.forEach((cleanup) => cleanup());
    controller.destroy();
  });
});
