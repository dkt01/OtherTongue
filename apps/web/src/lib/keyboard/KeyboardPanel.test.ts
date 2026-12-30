import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardController } from './controller.svelte';
import KeyboardPanel from './KeyboardPanel.svelte';
import { keyboardTarget } from './keyboardTarget';
import { keyboardLanguages } from './languages';

// The panel with the real Telugu layout and composer (keyboard spec sections 7.1, 7.2 and 7.4).

let controller: KeyboardController;
let cleanups: (() => void)[] = [];

beforeEach(() => {
  controller = new KeyboardController(keyboardLanguages);
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => run());
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
});

afterEach(() => {
  controller.destroy();
  cleanups.forEach((cleanup) => cleanup());
  cleanups = [];
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A field with the keyboard, its toggle and the panel. */
async function open(value = '') {
  const field = document.createElement('input');
  const toggle = document.createElement('button');
  toggle.setAttribute('data-keyboard-toggle', '');
  document.body.append(field, toggle);
  cleanups.push(keyboardTarget({ lang: 'te' }, controller)(field));
  field.value = value;
  field.focus();
  await controller.focus(field);
  const panel = mount(KeyboardPanel, { target: document.body, props: { controller } });
  cleanups.push(() => unmount(panel));
  flushSync();
  return { field, toggle };
}

const key = (id: string) => document.querySelector<HTMLButtonElement>(`[data-key-id="te-${id}"]`)!;
const signs = () => document.querySelector('[role="group"]');
const down = (el: Element) =>
  el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
const up = () => window.dispatchEvent(new MouseEvent('pointerup'));

describe('structure', () => {
  it('has a named panel and an empty status span from the mount', async () => {
    await open();
    const panel = document.querySelector('section')!;
    expect(panel.getAttribute('aria-label')).toBe('Telugu keyboard');
    const status = panel.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('');
    expect(status.parentElement!.hasAttribute('role')).toBe(false);
  });

  it('gives a letter the name and then the glyph, in Telugu', async () => {
    await open();
    const spans = key('ka').querySelectorAll('span');
    expect(key('ka').textContent).toBe('ka క');
    expect(spans[1]!.getAttribute('lang')).toBe('te');
  });

  it('keeps the dotted circle out of the name, and Latin labels out of Telugu', async () => {
    await open('క');
    const circle = key('sign-i').querySelector('[aria-hidden="true"]')!;
    expect(circle.textContent).toBe('◌');
    expect(key('zwnj').querySelector('[lang]')).toBeNull();
    expect(key('zwnj').textContent).toContain('ZWNJ');
  });

  it('starts on the consonants page, and a page button switches the page', async () => {
    await open();
    const [vowels, consonants] = [...document.querySelectorAll<HTMLButtonElement>('.page')];
    expect(consonants!.getAttribute('aria-pressed')).toBe('true');
    expect(key('ka')).not.toBeNull();
    vowels!.click();
    flushSync();
    expect(vowels!.getAttribute('aria-pressed')).toBe('true');
    expect(key('a')).not.toBeNull();
    expect(document.querySelector('[data-key-id="te-ka"]')).toBeNull();
  });

  it('has one tab stop: the first key of the page, then the last focused key', async () => {
    await open();
    const stops = () =>
      [...document.querySelectorAll<HTMLButtonElement>('section button')].filter(
        (b) => b.tabIndex === 0,
      );
    expect(stops()).toEqual([key('ka')]);
    key('ga').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    flushSync();
    expect(stops()).toEqual([key('ga')]);
  });
});

describe('sign row and unavailable keys', () => {
  it('shows the sign row only after a consonant or a virama', async () => {
    const { field } = await open();
    expect(signs()).toBeNull();
    expect(document.querySelector('.slot')).not.toBeNull();
    down(key('ka'));
    up();
    flushSync();
    expect(field.value).toBe('క');
    expect(signs()!.getAttribute('aria-label')).toBe('Vowel signs');
    expect(signs()!.querySelectorAll('button')).toHaveLength(12);
  });

  it('marks keys that the composer ignores as aria-disabled', async () => {
    await open();
    expect(key('virama').getAttribute('aria-disabled')).toBe('true');
    expect(key('ka').hasAttribute('aria-disabled')).toBe(false);
    down(key('ka'));
    up();
    flushSync();
    expect(key('virama').hasAttribute('aria-disabled')).toBe(false);
  });

  it('says "not available here" for a press on an unavailable key', async () => {
    const { field } = await open();
    down(key('virama'));
    up();
    await tick();
    expect(field.value).toBe('');
    expect(document.querySelector('[role="status"]')!.textContent).toBe('not available here');
  });

  it('marks every key of a read-only field', async () => {
    const field = document.createElement('input');
    field.readOnly = true;
    document.body.append(field);
    cleanups.push(keyboardTarget({ lang: 'te' }, controller)(field));
    field.focus();
    await controller.focus(field);
    const panel = mount(KeyboardPanel, { target: document.body, props: { controller } });
    cleanups.push(() => unmount(panel));
    flushSync();
    expect(key('ka').getAttribute('aria-disabled')).toBe('true');
  });

  it('moves focus to the first key before the row hides (section 7.2, item 11)', async () => {
    const { field } = await open('క');
    flushSync();
    const sign = signs()!.querySelector<HTMLButtonElement>('[data-key-id="te-sign-i"]')!;
    sign.focus();
    sign.click();
    flushSync();
    expect(field.value).toBe('కి');
    expect(signs()).toBeNull();
    expect(document.activeElement).toBe(key('ka'));
    expect(controller.target).toBe(field);
    expect(controller.open).toBe(true);
    await tick();
    expect(controller.panelUpdating).toBe(false);
    expect(controller.live.join('')).toBe('vowel sign i, vowel signs hidden');
  });
});

describe('hold to repeat and hide', () => {
  it('deletes once on a press, then repeats after the delay, and stops on release', async () => {
    vi.useFakeTimers();
    const { field } = await open('కకకకక');
    down(key('backspace'));
    expect(field.value).toBe('కకకక');
    vi.advanceTimersByTime(449);
    expect(field.value).toBe('కకకక');
    vi.advanceTimersByTime(1 + 80);
    expect(field.value).toBe('కక');
    up();
    expect(controller.live.join('')).toBe('deleted 2 characters');
    vi.advanceTimersByTime(1000);
    expect(field.value).toBe('కక');
  });

  it('types one character for a press and the click that follows it', async () => {
    const { field } = await open();
    down(key('ka'));
    up();
    key('ka').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(field.value).toBe('క');
    key('ka').click();
    expect(field.value).toBe('కక');
  });

  it('closes the panel with the hide key and moves focus to the toggle', async () => {
    const { toggle } = await open();
    key('hide').click();
    expect(controller.open).toBe(false);
    expect(controller.target).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });

  it('collapses with the header button, and moves focus only from the panel', async () => {
    const { field, toggle } = await open();
    document.querySelector<HTMLButtonElement>('.hide-button')!.click();
    expect(controller.open).toBe(false);
    expect(controller.target).toBe(field);
    expect(document.activeElement).toBe(field);
    controller.open = true;
    document.querySelector<HTMLButtonElement>('.hide-button')!.focus();
    document.querySelector<HTMLButtonElement>('.hide-button')!.click();
    expect(document.activeElement).toBe(toggle);
  });
});

describe('hide key after a press on another key (section 4.2, click rules)', () => {
  const click = (el: Element, detail = 1) =>
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
  /** The events of a touch tap. A key that left the DOM during the press gets no click. */
  function tap(el: Element): void {
    down(el);
    flushSync();
    up();
    el.dispatchEvent(new MouseEvent('pointerleave'));
    if (el.isConnected) click(el);
    flushSync();
  }

  it('closes on the first tap after a sign key that left the DOM before its click', async () => {
    const { field, toggle } = await open();
    tap(key('ka'));
    const sign = key('sign-aa');
    tap(sign);
    expect(sign.isConnected).toBe(false);
    tap(key('hide'));
    expect(controller.open).toBe(false);
    expect(document.activeElement).toBe(toggle);
    expect(field.value).toBe('కా');
  });

  it('closes on the first tap after a letter key, and with no key before it', async () => {
    for (const letters of [['ka'], []]) {
      const { toggle } = await open();
      const hide = vi.spyOn(controller, 'hideKey');
      letters.forEach((id) => tap(key(id)));
      tap(key('hide'));
      expect(hide).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(toggle);
      hide.mockRestore();
      cleanups.splice(0).forEach((cleanup) => cleanup());
      document.body.replaceChildren();
    }
  });

  it('ignores a click that a press on another key sends to the hide key', async () => {
    await open();
    tap(key('hide'));
    await controller.focus(document.querySelector('input')!);
    down(key('ka'));
    up();
    click(key('hide'));
    expect(controller.open).toBe(true);
  });

  it('does not close on a pointerdown alone, or on a press that slides off', async () => {
    await open();
    down(key('hide'));
    expect(controller.open).toBe(true);
    key('hide').dispatchEvent(new MouseEvent('pointerleave'));
    up();
    expect(controller.open).toBe(true);
  });

  it('closes on a click with detail 0 after a press on another key', async () => {
    await open();
    down(key('ka'));
    up();
    click(key('hide'), 0);
    expect(controller.open).toBe(false);
  });
});

describe('touch presses in a scrolling key area', () => {
  /** A pointer event of a finger. jsdom has no PointerEvent: a mouse event gets the fields. */
  function touch(type: string, pointerId: number, clientX = 0) {
    return Object.assign(
      new MouseEvent(type, {
        bubbles: type !== 'pointerleave',
        cancelable: true,
        button: 0,
        clientX,
      }),
      { pointerId, pointerType: 'touch' },
    );
  }
  const fingerDown = (id: string, pointerId: number) =>
    key(id).dispatchEvent(touch('pointerdown', pointerId));
  const fingerUp = (pointerId: number, clientX = 0) =>
    window.dispatchEvent(touch('pointerup', pointerId, clientX));

  /** The key area overflows, as on a short screen. */
  async function openScrolling() {
    const opened = await open();
    const scroll = document.querySelector('.scroll')!;
    Object.defineProperty(scroll, 'scrollHeight', { value: 200, configurable: true });
    Object.defineProperty(scroll, 'clientHeight', { value: 50, configurable: true });
    return opened;
  }

  it('types nothing on pointerdown, and the key on release', async () => {
    const { field } = await openScrolling();
    fingerDown('ka', 1);
    expect(field.value).toBe('');
    fingerUp(1);
    expect(field.value).toBe('క');
  });

  it('types two overlapping presses in the order of the presses', async () => {
    const { field } = await openScrolling();
    fingerDown('ka', 1);
    fingerDown('kha', 2);
    fingerUp(1);
    fingerUp(2);
    expect(field.value).toBe('కఖ');
  });

  it('types nothing for a release off the key, a cancel or a leave', async () => {
    const { field } = await openScrolling();
    fingerDown('ka', 1);
    fingerUp(1, 500);
    fingerDown('kha', 2);
    key('kha').dispatchEvent(touch('pointercancel', 2));
    fingerUp(2);
    fingerDown('ga', 3);
    key('ga').dispatchEvent(touch('pointerleave', 3));
    fingerUp(3);
    expect(field.value).toBe('');
  });

  it('types nothing when a second finger lands, and nothing when both cancel', async () => {
    const { field } = await openScrolling();
    fingerDown('ka', 1);
    fingerDown('kha', 2);
    expect(field.value).toBe('');
    key('ka').dispatchEvent(touch('pointercancel', 1));
    key('kha').dispatchEvent(touch('pointercancel', 2));
    expect(field.value).toBe('');
  });

  it('holds a finished press until the press before it is finished', async () => {
    const { field } = await openScrolling();
    fingerDown('ka', 1);
    fingerDown('kha', 2);
    fingerUp(2);
    key('kha').dispatchEvent(touch('pointerleave', 2));
    expect(field.value).toBe('');
    fingerUp(1);
    expect(field.value).toBe('కఖ');
  });

  it('types finger 2 when it finished and finger 1 was cancelled', async () => {
    const { field } = await openScrolling();
    fingerDown('ka', 1);
    fingerDown('kha', 2);
    fingerUp(2);
    expect(field.value).toBe('');
    window.dispatchEvent(touch('pointercancel', 1));
    expect(field.value).toBe('ఖ');
  });

  it('types a key of pointerdown after the waiting press, not before it', async () => {
    const { field } = await openScrolling();
    fingerDown('ka', 1);
    fingerDown('space', 2);
    expect(field.value).toBe('');
    fingerUp(2, 500);
    expect(field.value).toBe('');
    fingerUp(1);
    expect(field.value).toBe('క ');
  });

  it('deletes after a waiting press, not before it, and starts no repeat behind it', async () => {
    const { field } = await openScrolling();
    vi.useFakeTimers();
    try {
      field.value = 'అఆ';
      field.setSelectionRange(2, 2);
      fingerDown('ka', 1);
      fingerDown('backspace', 2);
      vi.advanceTimersByTime(2000);
      expect(field.value).toBe('అఆ');
      fingerUp(1);
      expect(field.value).toBe('అఆ');
      fingerUp(2);
      expect(field.value).toBe('అఆ');
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets a cancel on the window end a press, and drops a press whose key left the DOM', async () => {
    const { field } = await openScrolling();
    fingerDown('ka', 1);
    window.dispatchEvent(touch('pointercancel', 1));
    fingerDown('kha', 2);
    key('kha').remove();
    fingerDown('ga', 3);
    fingerUp(3);
    expect(field.value).toBe('గ');
  });
});
