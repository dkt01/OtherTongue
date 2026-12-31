import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlacement, placeDock } from './placement';

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('placement', () => {
  it('pads the scroll container by the panel height and gives the old padding back', () => {
    const scroller = document.createElement('div');
    scroller.style.paddingBottom = '4px';
    const placement = createPlacement(scroller);
    placement.setHeight(240);
    expect(scroller.style.paddingBottom).toBe('240px');
    expect(scroller.style.scrollPaddingBottom).toBe('240px');
    placement.setHeight(300);
    expect(scroller.style.paddingBottom).toBe('300px');
    placement.release();
    expect(scroller.style.paddingBottom).toBe('4px');
    expect(scroller.style.scrollPaddingBottom).toBe('');
  });

  it('a height of 0 removes the padding', () => {
    const scroller = document.createElement('div');
    const placement = createPlacement(scroller);
    placement.setHeight(100);
    placement.setHeight(0);
    expect(scroller.style.paddingBottom).toBe('');
  });

  it('scrolls the field into view with block nearest', () => {
    const field = document.createElement('input');
    const scrollIntoView = vi.fn();
    field.scrollIntoView = scrollIntoView;
    createPlacement(document.createElement('div')).reveal(field);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it('runs the step after the reveal, with the field', () => {
    const field = document.createElement('textarea');
    field.scrollIntoView = vi.fn();
    const revealed = vi.fn();
    const placement = createPlacement(document.createElement('div'), revealed);
    placement.reveal(field);
    placement.reveal(null);
    expect(revealed.mock.calls).toEqual([[field]]);
  });

  it('does nothing without a field', () => {
    expect(() => createPlacement(document.createElement('div')).reveal(null)).not.toThrow();
  });

  it('the dock attachment follows the height, reveals the field and cleans up', () => {
    let notify: () => void = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const scroller = document.createElement('div');
    const field = document.createElement('input');
    field.scrollIntoView = vi.fn();
    const dock = document.createElement('div');
    let height = 200;
    Object.defineProperty(dock, 'offsetHeight', { get: () => height });
    const cleanup = placeDock(() => field, createPlacement(scroller))(dock);
    expect(scroller.style.paddingBottom).toBe('200px');
    expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
    height = 260;
    notify();
    expect(scroller.style.paddingBottom).toBe('260px');
    expect(field.scrollIntoView).toHaveBeenCalledTimes(2);
    cleanup();
    expect(scroller.style.paddingBottom).toBe('');
  });

  function observed(getField: () => Element | null, initial: number) {
    let notify: () => void = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const dock = document.createElement('div');
    const state = { height: initial };
    Object.defineProperty(dock, 'offsetHeight', { get: () => state.height });
    placeDock(getField, createPlacement(document.createElement('div')))(dock);
    return { state, notify: () => notify() };
  }

  it('a height shrink does not scroll the field again', () => {
    const field = document.createElement('input');
    field.scrollIntoView = vi.fn();
    const { state, notify } = observed(() => field, 300);
    expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
    state.height = 200;
    notify();
    expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
    state.height = 250;
    notify();
    expect(field.scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it('a new target field scrolls into view', () => {
    const first = document.createElement('input');
    const second = document.createElement('input');
    first.scrollIntoView = vi.fn();
    second.scrollIntoView = vi.fn();
    let field = first;
    const { notify } = observed(() => field, 300);
    field = second;
    notify();
    expect(second.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(first.scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
