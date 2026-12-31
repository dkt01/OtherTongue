import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeLanguage, KEYS } from '../../test/keyboard-fixtures';
import { KeyboardController, keyboard, type KeyboardTargetOptions } from './controller.svelte';
import { dock } from './dock.svelte';
import E2eHarness from './E2eHarness.svelte';
import { keyboardTarget } from './keyboardTarget';
import { keyboardLanguages } from './languages';

let controller: KeyboardController;
let cleanups: (() => void)[] = [];
const made: KeyboardController[] = [];

/** A controller that the test removes at its end, with its document listeners. */
function track(created: KeyboardController): KeyboardController {
  made.push(created);
  return created;
}

beforeEach(() => {
  controller = track(new KeyboardController({ te: async () => fakeLanguage }));
  // Run an animation frame at once, unless a test holds it back.
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => run());
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
});

afterEach(() => {
  cleanups.forEach((cleanup) => cleanup());
  cleanups = [];
  made.splice(0).forEach((created) => created.destroy());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

interface Setup extends Partial<KeyboardTargetOptions> {
  tag?: 'input' | 'textarea';
  parent?: Element;
}

function attach({ tag = 'input', parent = document.body, ...options }: Setup = {}) {
  const field = document.createElement(tag);
  parent.append(field);
  cleanups.push(keyboardTarget({ lang: 'te', ...options }, controller)(field));
  return field;
}

/** Attaches a field, focuses it and waits for the language. */
async function target(options: Setup = {}, value = '', start = value.length, end = start) {
  const field = attach(options);
  field.value = value;
  field.setSelectionRange(start, end);
  field.focus();
  await controller.focus(field);
  return field;
}

const inputs = (field: Element) => {
  const seen: [string, string | null][] = [];
  field.addEventListener('input', (event) => {
    const { inputType, data } = event as InputEvent;
    // happy-dom gives an empty string where a browser gives null.
    seen.push([inputType, data || null]);
  });
  return seen;
};

function toggleAfter(field: Element) {
  const toggle = document.createElement('button');
  toggle.setAttribute('data-keyboard-toggle', '');
  field.after(toggle);
  return toggle;
}

/** The text of the live region that the last announcement used. */
const announced = () => controller.live.join('');

describe('edits', () => {
  it('inserts at the caret, moves the caret and sends insertText', async () => {
    const field = await target({}, 'ab', 1);
    const seen = inputs(field);
    controller.press(KEYS.ka);
    expect(field.value).toBe('aకb');
    expect([field.selectionStart, field.selectionEnd]).toEqual([2, 2]);
    expect(seen).toEqual([['insertText', 'క']]);
    expect(announced()).toBe('ka');
  });

  it('sends insertReplacementText when a key replaces a selection', async () => {
    const field = await target({}, 'abc', 0, 2);
    const seen = inputs(field);
    controller.press(KEYS.ka);
    expect(field.value).toBe('కc');
    expect(field.selectionStart).toBe(1);
    expect(seen).toEqual([['insertReplacementText', 'క']]);
  });

  it('sends backspace to applyBackspace: no control character reaches the field', async () => {
    const field = await target({}, 'కి');
    const seen = inputs(field);
    const applyKey = vi.spyOn(fakeLanguage.composer, 'compose');
    controller.press(KEYS.backspace);
    expect(field.value).toBe('క');
    expect(field.selectionStart).toBe(1);
    expect(seen).toEqual([['deleteContentBackward', null]]);
    expect(applyKey).not.toHaveBeenCalled();
    expect(announced()).toBe('deleted vowel sign i');
  });

  it('announces the deletion when an ignored key deletes a selection', async () => {
    const field = await target({}, 'కి', 0, 2);
    // The virama has nothing before it here, so the composer ignores it.
    controller.press(KEYS.virama);
    expect(field.value).toBe('');
    expect(announced()).toBe('deleted 2 characters');

    field.value = 'క';
    field.setSelectionRange(0, 1);
    controller.press(KEYS.virama);
    expect(announced()).toBe('deleted ka');
  });

  it('shows "not available here" for a key that changes nothing', async () => {
    const field = await target();
    const seen = inputs(field);
    controller.press(KEYS.virama);
    expect(controller.message).toBe('not available here');
    expect(seen).toEqual([]);
    expect(announced()).toBe('');
  });

  it('does not change a read-only field', async () => {
    const field = await target({}, 'క');
    field.readOnly = true;
    controller.press(KEYS.backspace);
    expect(field.value).toBe('క');
    expect(controller.message).toBe('not available here');
  });
});

describe('Enter', () => {
  it('calls onsubmit', async () => {
    const onsubmit = vi.fn();
    const field = await target({ onsubmit, tag: 'textarea' });
    controller.press(KEYS.enter);
    expect(onsubmit).toHaveBeenCalledOnce();
    expect(field.value).toBe('');
  });

  it('inserts a line break in a textarea', async () => {
    const field = await target({ tag: 'textarea' }, 'ab', 1);
    controller.press(KEYS.enter);
    expect(field.value).toBe('a\nb');
    expect(field.selectionStart).toBe(2);
  });

  it('says "not available here" for an input with no onsubmit and no form', async () => {
    const field = await target({}, 'a');
    controller.press(KEYS.enter);
    expect(field.value).toBe('a');
    expect(controller.message).toBe('not available here');
    expect(announced()).toBe('');
  });

  it('submits the form of an input', async () => {
    const form = document.createElement('form');
    document.body.append(form);
    const submit = vi.spyOn(form, 'requestSubmit').mockImplementation(() => {});
    await target({ parent: form });
    controller.press(KEYS.enter);
    expect(submit).toHaveBeenCalledOnce();
  });
});

describe('announcements (section 7.3)', () => {
  it('uses the two regions in turn, so equal texts are both announced', async () => {
    await target();
    controller.press(KEYS.ka);
    expect(controller.live).toEqual(['', 'ka']);
    controller.press(KEYS.ka);
    expect(controller.live).toEqual(['ka', '']);
  });

  it('announces accepted keys with focus in the field unless announceInField is false', async () => {
    const field = await target();
    expect(controller.announceInField).toBe(true);
    controller.announceInField = false;
    expect(document.activeElement).toBe(field);
    controller.press(KEYS.ka);
    expect(announced()).toBe('');
    field.blur();
    vi.mocked(document.hasFocus).mockReturnValue(false);
    await controller.focus(field);
    controller.press(KEYS.ka);
    expect(announced()).toBe('ka');
  });

  it('names the zero width non-joiner when backspace removes it', async () => {
    await target({}, 'క్‌');
    controller.press(KEYS.backspace);
    expect(announced()).toBe('deleted zero width non-joiner');
  });

  it('names a vowel sign after a sign key whose output is the vowel letter (the real layout)', async () => {
    // As in the Telugu layout: the sign key outputs the vowel letter, and the field holds the sign.
    const signKey = { ...KEYS.sign, output: 'ఇ' };
    const real: typeof fakeLanguage = {
      ...fakeLanguage,
      layout: {
        ...fakeLanguage.layout,
        pages: [
          {
            ...fakeLanguage.layout.pages[0]!,
            rows: [[KEYS.ka, { ...KEYS.ka, id: 'te-i', nameId: 'i', output: 'ఇ', glyph: 'ఇ' }]],
          },
        ],
        optionalRows: [{ context: ['after-consonant'], keys: [signKey] }],
      },
      keyName: (nameId) => (nameId === 'i' ? 'i' : fakeLanguage.keyName(nameId)),
    };
    controller = track(new KeyboardController({ te: async () => real }));
    await target({}, 'కి');
    controller.press(KEYS.backspace);
    expect(announced()).toBe('deleted vowel sign i');
  });

  it('says "deleted character" for a code point with no name', async () => {
    await target({}, 'a😀');
    controller.press(KEYS.backspace);
    expect(announced()).toBe('deleted character');
  });

  it('shows "nothing to delete" at offset 0', async () => {
    await target();
    controller.press(KEYS.backspace);
    expect(controller.message).toBe('nothing to delete');
    expect(announced()).toBe('');
  });

  it('announces the first deletion of a hold, then the number that the repeat removed', async () => {
    const field = await target({}, 'కికికి');
    controller.press(KEYS.backspace);
    expect(announced()).toBe('deleted vowel sign i');
    for (let step = 0; step < 6; step += 1) controller.press(KEYS.backspace, true);
    expect(field.value).toBe('');
    expect(announced()).toBe('deleted vowel sign i');
    expect(controller.message).toBe('');
    controller.endRepeat();
    expect(announced()).toBe('deleted 5 characters');
  });

  it('says nothing at the end of a press with no repeat', async () => {
    await target({}, 'క');
    controller.press(KEYS.backspace);
    controller.endRepeat();
    expect(announced()).toBe('deleted ka');
  });

  it('empties the message line first, so an equal message is announced again', async () => {
    await target();
    const frames: (() => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
    controller.press(KEYS.backspace);
    frames.shift()?.();
    expect(controller.message).toBe('nothing to delete');
    controller.press(KEYS.backspace);
    expect(controller.message).toBe('');
    frames.shift()?.();
    expect(controller.message).toBe('nothing to delete');
    controller.press(KEYS.ka);
    expect(controller.message).toBe('');
  });
});

describe('IME composition', () => {
  const start = (field: Element) => field.dispatchEvent(new Event('compositionstart'));

  it('blocks keys and shows the message until compositionend', async () => {
    const field = await target();
    start(field);
    controller.press(KEYS.ka);
    expect(field.value).toBe('');
    expect(controller.message).toBe('Finish the word in your system keyboard first');
    expect(announced()).toBe('');
    field.dispatchEvent(new Event('compositionend'));
    controller.press(KEYS.ka);
    expect(field.value).toBe('క');
  });

  it('ends on focusout', async () => {
    const field = await target();
    start(field);
    vi.mocked(document.hasFocus).mockReturnValue(false);
    field.blur();
    controller.press(KEYS.ka);
    expect(field.value).toBe('క');
  });

  it.each(['pointerdown', 'click'])('ends on %s of a toggle rendered later', async (type) => {
    const field = await target();
    const toggle = toggleAfter(field);
    start(field);
    toggle.dispatchEvent(new Event(type, { bubbles: true }));
    controller.press(KEYS.ka);
    expect(field.value).toBe('క');
  });
});

describe('target and panel', () => {
  it('sets the dock, the key shortcut, the target and the default page', async () => {
    const field = await target();
    expect(dock.controller).toBe(controller);
    expect(field.getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowDown');
    expect(controller.target).toBe(field);
    expect(controller.open).toBe(true);
    expect(controller.page).toBe('consonants');
  });

  it('takes the first page from the options', async () => {
    await target({ page: 'vowels' });
    expect(controller.page).toBe('vowels');
  });

  it('stays closed for a language with no module', async () => {
    controller = track(new KeyboardController({}));
    await target();
    expect(controller.open).toBe(false);
    expect(controller.target).toBeNull();
  });

  it('loads the language once for calls that overlap', async () => {
    const loader = vi.fn(async () => fakeLanguage);
    controller = track(new KeyboardController({ te: loader }));
    const field = attach();
    await Promise.all([controller.focus(field), controller.focusPanel(field)]);
    expect(loader).toHaveBeenCalledOnce();
  });

  it('says that the keyboard did not load', async () => {
    controller = track(new KeyboardController({ te: () => Promise.reject(new Error('offline')) }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await target();
    expect(controller.loadError).toBe(
      'We could not load the keyboard. Reload the page to try again.',
    );
    expect(controller.loaded).toBeNull();
  });

  it('loads at the next call after a failure, and does not move focus unasked', async () => {
    const loader = vi.fn(async () => fakeLanguage).mockRejectedValueOnce(new Error('offline'));
    controller = track(new KeyboardController({ te: loader }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const field = attach();
    field.focus();
    await controller.focusPanel(field);
    expect(controller.loaded).toBeNull();

    await controller.focus(field);
    expect(controller.loaded).not.toBeNull();
    expect(controller.loadError).toBe('');
    const panel = document.createElement('section');
    panel.innerHTML = '<button>ka</button>';
    document.body.append(panel);
    controller.panelRoot(panel);
    expect(document.activeElement).toBe(field);
  });

  it('runs the focus-leave check when focus leaves the toggle', async () => {
    const field = await target();
    const toggle = toggleAfter(field);
    const leave = (relatedTarget: EventTarget) =>
      toggle.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }));
    leave(field);
    expect(controller.target).toBe(field);
    leave(document.body);
    expect(controller.target).toBeNull();
  });

  it('keeps the target when focus goes to the panel, the toggle or another field', async () => {
    const field = await target();
    const panel = document.createElement('section');
    const key = document.createElement('button');
    panel.append(key);
    const toggle = document.createElement('span');
    toggle.innerHTML = '<button data-keyboard-toggle></button><span>hint</span>';
    field.after(toggle);
    document.body.append(panel);
    controller.panelRoot(panel);
    const other = attach();
    for (const next of [field, key, toggle.querySelector('button'), other]) {
      controller.focusLeft(next);
      expect(controller.target).toBe(field);
    }
    controller.focusLeft(document.body);
    expect(controller.target).toBeNull();
    expect(controller.open).toBe(false);
  });

  it('keeps the target on a lost focus when the window has none, or during a redraw', async () => {
    const field = await target();
    vi.mocked(document.hasFocus).mockReturnValue(false);
    controller.focusLeft(null);
    expect(controller.target).toBe(field);
    vi.mocked(document.hasFocus).mockReturnValue(true);
    controller.panelUpdating = true;
    controller.focusLeft(null);
    expect(controller.target).toBe(field);
    controller.panelUpdating = false;
    controller.focusLeft(null);
    expect(controller.target).toBeNull();
  });

  describe('a pointer press that moves focus out of the field', () => {
    const fire = (type: string, init: PointerEventInit = {}) =>
      document.dispatchEvent(
        type.startsWith('pointer')
          ? new PointerEvent(type, { isPrimary: true, button: 0, bubbles: true, ...init })
          : new MouseEvent(type, { bubbles: true }),
      );
    /** A press on a button outside the field: focus leaves while the press is down. */
    async function pressOutside() {
      const field = await target();
      fire('pointerdown');
      field.blur();
      controller.focusLeft(document.body);
      expect(controller.target).toBe(field);
      expect(controller.open).toBe(true);
      return field;
    }

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('keeps the panel until the click, then closes it', async () => {
      const field = await pressOutside();
      fire('pointerup');
      expect(controller.target).toBe(field);
      fire('click');
      expect(controller.target).toBeNull();
      expect(controller.open).toBe(false);
    });

    it('closes when the press is cancelled', async () => {
      await pressOutside();
      fire('pointercancel');
      expect(controller.target).toBeNull();
    });

    it('closes 300 ms after pointerup when no click comes', async () => {
      const field = await pressOutside();
      fire('pointerup');
      vi.advanceTimersByTime(299);
      expect(controller.target).toBe(field);
      vi.advanceTimersByTime(1);
      expect(controller.target).toBeNull();
    });

    it('closes when the context menu opens or the window loses focus', async () => {
      await pressOutside();
      fire('contextmenu');
      expect(controller.target).toBeNull();

      await pressOutside();
      window.dispatchEvent(new Event('blur'));
      expect(controller.target).toBeNull();
    });

    it('does not start a press for a secondary button or pointer', async () => {
      for (const init of [{ button: 2 }, { isPrimary: false }]) {
        const field = await target();
        fire('pointerdown', init);
        field.blur();
        controller.focusLeft(document.body);
        expect(controller.target).toBeNull();
      }
    });

    it('stays open when focus moved to the panel or the toggle', async () => {
      const field = await pressOutside();
      const toggle = toggleAfter(field);
      toggle.focus();
      fire('click');
      expect(controller.target).toBe(field);
    });

    it('removes its listeners and timer on destroy', async () => {
      await pressOutside();
      fire('pointerup');
      controller.destroy();
      vi.advanceTimersByTime(1000);
      expect(controller.target).not.toBeNull();
      fire('click');
      expect(controller.target).not.toBeNull();
    });

    it('stays open when focus came back to the field', async () => {
      const field = await target();
      fire('pointerdown');
      controller.focusLeft(document.body);
      field.focus();
      fire('pointerup');
      vi.advanceTimersByTime(1000);
      expect(controller.target).toBe(field);
    });

    it('closes at once with no press', async () => {
      await target();
      controller.focusLeft(document.body);
      expect(controller.target).toBeNull();
    });
  });

  it('hands over to another field', async () => {
    await target();
    const other = attach();
    other.focus();
    await controller.focus(other);
    expect(controller.target).toBe(other);
    expect(controller.open).toBe(true);
  });

  it('opens the panel on Alt+Down and focuses its first key', async () => {
    const field = await target();
    const panel = document.createElement('section');
    panel.innerHTML = '<button>ka</button>';
    document.body.append(panel);
    controller.panelRoot(panel);
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      altKey: true,
      cancelable: true,
    });
    field.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(panel.querySelector('button'));
    expect(controller.target).toBe(field);
  });

  it('updates the context on input and on selectionchange', async () => {
    const field = await target();
    expect(controller.context).toBe('start');
    field.value = 'క';
    field.setSelectionRange(1, 1);
    field.dispatchEvent(new Event('input'));
    expect(controller.context).toBe('after-consonant');
    field.setSelectionRange(0, 0);
    document.dispatchEvent(new Event('selectionchange'));
    expect(controller.context).toBe('start');
  });

  it('follows a caret that moves with no pointer, not a press or a selection', async () => {
    const field = await target();
    const show = vi.spyOn(controller, 'showCaretLine');
    const change = () => document.dispatchEvent(new Event('selectionchange'));
    field.value = 'కక';
    field.setSelectionRange(1, 1);
    change();
    expect(show).toHaveBeenCalledTimes(1);
    field.setSelectionRange(0, 2);
    change();
    document.dispatchEvent(new PointerEvent('pointerdown', { isPrimary: true, button: 0 }));
    field.setSelectionRange(2, 2);
    change();
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('clears the target when the field goes away', async () => {
    const field = await target();
    cleanups.pop()?.();
    expect(controller.target).toBeNull();
    expect(field.hasAttribute('aria-keyshortcuts')).toBe(false);
  });
});

describe('a field with bind:value', () => {
  it('updates the bound value when the controller applies an edit', async () => {
    keyboardLanguages.te = async () => fakeLanguage;
    const harness = mount(E2eHarness, { target: document.body });
    flushSync();
    try {
      const field = document.querySelector<HTMLInputElement>('#kb-first')!;
      field.focus();
      await keyboard.focus(field);
      keyboard.press(KEYS.ka);
      keyboard.press(KEYS.sign);
      flushSync();
      expect(document.querySelector('[data-testid="first"]')?.textContent).toBe('కి');
    } finally {
      await unmount(harness);
      delete keyboardLanguages.te;
    }
  });
});

describe('release with focus in the panel', () => {
  async function inPanel() {
    const field = await target();
    const toggle = toggleAfter(field);
    const panel = document.createElement('section');
    const key = document.createElement('button');
    panel.append(key);
    document.body.append(panel);
    controller.panelRoot(panel);
    key.focus();
    return { field, toggle, key };
  }

  it('hands the focus to the toggle (section 7.2, item 10)', async () => {
    const { field, toggle } = await inPanel();
    controller.release(field);
    expect(controller.open).toBe(false);
    expect(document.activeElement).toBe(toggle);
  });

  it('hands the focus to another attached field if the toggle is gone', async () => {
    const { field, toggle } = await inPanel();
    const other = attach();
    toggle.remove();
    controller.release(field);
    expect(document.activeElement).toBe(other);
  });

  it('does not move the focus if it is outside the panel', async () => {
    const field = await target();
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    controller.release(field);
    expect(document.activeElement).toBe(outside);
  });
});

describe('unavailable keys', () => {
  it('lists the keys that the composer ignores', async () => {
    const field = await target();
    expect([...controller.unavailable]).toEqual([KEYS.virama.id]);
    field.value = 'క';
    field.setSelectionRange(1, 1);
    controller.refresh();
    expect([...controller.unavailable]).toEqual([]);
  });
});
