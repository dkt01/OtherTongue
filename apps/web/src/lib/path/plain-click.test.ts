import { describe, expect, it, vi } from 'vitest';
import { plainClick } from './plain-click';

describe('plainClick', () => {
  it('runs the action in place of a plain click', () => {
    const action = vi.fn();
    const event = new MouseEvent('click', { cancelable: true });
    plainClick(action)(event);
    expect(action).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }])(
    'leaves a click with %o to the browser',
    (init) => {
      const action = vi.fn();
      const event = new MouseEvent('click', { cancelable: true, ...init });
      plainClick(action)(event);
      expect(action).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    },
  );
});
