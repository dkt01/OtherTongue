// The frame of a main page: the order of its parts on a phone and on desktop, the current place,
// the name of "You", the icon of a sync state that needs the learner, and "Skip to places". A real
// browser checks the layout (e2e/places.spec.ts).
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Icon from '../player/Icon.svelte';
import { needsLearner, syncWords, type SyncState, type SyncWords } from '../sync/words';
import PageShell from './PageShell.svelte';
import type { Place } from './places';

type View = Pick<SyncWords, 'short' | 'icon'> & { newNotice: boolean; needsLearner: boolean };
const sync = vi.hoisted(() => ({ view: null as View | null }));
vi.mock('../sync/view', () => ({ syncView: () => sync.view }));

/** What `syncView` gives the shell for a state: the words and the icon of the app. */
function viewOf(state: SyncState, { pending = 0, newNotice = false } = {}): View {
  const { short, icon } = syncWords(state, pending, '2026-12-13T10:00:00.000Z');
  return { short, icon, newNotice, needsLearner: needsLearner(state) };
}

let cleanup = () => {};
afterEach(() => {
  cleanup();
  cleanup = () => {};
  sync.view = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** `desktop`: the window is 48rem wide or more. */
function layout(desktop: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: desktop,
    addEventListener() {},
    removeEventListener() {},
  }));
}

beforeEach(() => layout(false));

function render(props: { place: Place | null; help?: boolean }) {
  const nav = { openPlace: vi.fn(), openHelp: vi.fn() };
  const children = createRawSnippet(() => ({
    render: () => '<div><h1 tabindex="-1">Page</h1></div>',
  }));
  const target = document.body.appendChild(document.createElement('div'));
  const app = mount(PageShell, { target, props: { ...props, nav, children } });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return { target, nav };
}

const places = (target: Element) => [...target.querySelectorAll<HTMLAnchorElement>('nav a')];
/** The text of a link without its decoration: the letter of the Script place is `aria-hidden`. */
function words(link: Element) {
  const copy = link.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden]')) hidden.remove();
  return copy.textContent!.trim();
}
/** The drawing of an icon of the app: the `d` of its path. */
function drawing(name: SyncWords['icon']) {
  const target = document.createElement('div');
  const icon = mount(Icon, { target, props: { name } });
  flushSync();
  const d = target.querySelector('path')!.getAttribute('d');
  void unmount(icon);
  return d;
}
/** The parts of the page, in the DOM order. */
const order = (target: Element) =>
  [...target.querySelectorAll('header, main, nav')].map((part) => part.localName);

describe('PageShell', () => {
  it('has the 4 places one time, with their addresses, in a navigation named "Main"', () => {
    const { target } = render({ place: 'learn' });
    expect(target.querySelectorAll('nav')).toHaveLength(1);
    expect(target.querySelector('nav')!.getAttribute('aria-label')).toBe('Main');
    expect(places(target).map((a) => [words(a), a.getAttribute('href')])).toEqual([
      ['Learn', '/'],
      ['Script', '/script'],
      ['Dictionary', '/dictionary'],
      ['You', '/you'],
    ]);
  });

  it('puts the top bar, the page and then the place bar on a phone', () => {
    const { target } = render({ place: 'learn' });
    expect(order(target)).toEqual(['header', 'main', 'nav']);
    // The app name is not in view on a phone. A screen reader reads it.
    expect(target.querySelector('header .visually-hidden')!.textContent).toBe('Other Tongue');
  });

  it('puts the rail first on desktop, with the app name in view', () => {
    layout(true);
    const { target } = render({ place: 'learn' });
    expect(order(target)).toEqual(['nav', 'header', 'main']);
    expect(target.querySelector('.rail .app-name')!.textContent).toBe('Other Tongue');
    expect(target.querySelector('header')!.textContent!.trim()).toBe('Help');
  });

  it.each(['learn', 'script', 'dictionary', 'you'] as const)(
    'marks only the place %s as the current page',
    (place) => {
      const { target } = render({ place });
      const current = places(target).filter((a) => a.getAttribute('aria-current') === 'page');
      expect(current.map((a) => a.dataset.focus)).toEqual([`place-${place}`]);
      expect(target.querySelector('.help')!.hasAttribute('aria-current')).toBe(false);
    },
  );

  it('marks Help, and no place, on the Help page', () => {
    const { target } = render({ place: null, help: true });
    expect(target.querySelector('nav [aria-current]')).toBeNull();
    expect(target.querySelector('.help')!.getAttribute('aria-current')).toBe('page');
  });

  it('says the sync state in the second line of "You", and in its name', () => {
    sync.view = viewOf('offline');
    const you = places(render({ place: 'learn' }).target)[3]!;
    expect(you.querySelector('small')!.textContent).toBe('Offline');
    expect(you.getAttribute('aria-label')).toBe('You, Offline');
  });

  // Design standard, "Place bar and rail", rule 2.
  describe('the icon of the sync state in the second line of "You"', () => {
    it.each([
      ['signIn', 'Sign in', 'alert'],
      ['update', 'Update needed', 'update'],
    ] as const)('shows for the state %s, before the words', (state, short, icon) => {
      sync.view = viewOf(state);
      const you = places(render({ place: 'learn' }).target)[3]!;
      const line = you.querySelector('small')!;
      const icons = [...line.querySelectorAll('svg')];
      expect(icons).toHaveLength(1);
      expect(icons[0]!.querySelector('path')!.getAttribute('d')).toBe(drawing(icon));
      // The icon, then the words. The text of the line is the words only.
      expect(line.firstChild).toBe(icons[0]);
      expect(line.textContent).toBe(short);
      // The icon is a decoration. The name and the words do not change.
      expect(icons[0]!.getAttribute('aria-hidden')).toBe('true');
      expect(you.getAttribute('aria-label')).toBe('You, ' + short);
      expect(words(you).split(/\s+/).join(' ')).toBe('You ' + short);
    });

    it.each([
      ['offline', 0, 'Offline'],
      ['offline', 3, 'Offline'],
      ['syncing', 1, 'Syncing'],
      ['waiting', 3, '3 waiting'],
      ['waiting', 0, 'Not synced'],
      ['synced', 0, 'Synced'],
    ] as const)('does not show for the state %s with %i waiting', (state, pending, short) => {
      sync.view = viewOf(state, { pending });
      const you = places(render({ place: 'learn' }).target)[3]!;
      const line = you.querySelector('small')!;
      expect(line.textContent).toBe(short);
      expect(line.querySelector('svg')).toBeNull();
    });

    it.each(['learn', 'you'] as const)(
      'gives the place no class of its own on the page %s: it is current or not, as each place',
      (place) => {
        sync.view = viewOf('signIn');
        const you = places(render({ place }).target)[3]!;
        expect(you.className).toBe('place');
        expect(you.getAttribute('aria-current')).toBe(place === 'you' ? 'page' : null);
        expect(you.querySelectorAll('small svg')).toHaveLength(1);
      },
    );

    it('shows with the mark of a new notice: the 2 are decorations, and the name says each', () => {
      sync.view = viewOf('signIn', { newNotice: true });
      const you = places(render({ place: 'learn' }).target)[3]!;
      expect(you.getAttribute('aria-label')).toBe('You, Sign in, 1 new notice');
      expect(you.querySelector('.newmark')!.getAttribute('aria-hidden')).toBe('true');
      expect(you.querySelector('small svg')!.getAttribute('aria-hidden')).toBe('true');
    });
  });

  it('gives a plain click to the app, and leaves a click with a modifier key to the browser', () => {
    const { target, nav } = render({ place: 'learn' });
    const script = places(target)[1]!;
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    script.dispatchEvent(plain);
    expect(nav.openPlace).toHaveBeenCalledExactlyOnceWith('script');
    expect(plain.defaultPrevented).toBe(true);
    const inNewTab = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    inNewTab.preventDefault = vi.fn();
    script.dispatchEvent(inNewTab);
    expect(nav.openPlace).toHaveBeenCalledTimes(1);
    expect(inNewTab.preventDefault).not.toHaveBeenCalled();
    target.querySelector<HTMLElement>('.help')!.click();
    expect(nav.openHelp).toHaveBeenCalledTimes(1);
  });

  it('has "Skip to content" as the first link, and it moves the focus to the page', () => {
    const { target } = render({ place: 'learn' });
    const first = target.querySelector('a')!;
    expect(first.textContent!.trim()).toBe('Skip to content');
    first.click();
    expect(document.activeElement).toBe(target.querySelector('main'));
  });

  it('has the status region of the update notices as the first item of the page', () => {
    const { target } = render({ place: 'learn' });
    const first = target.querySelector('main')!.firstElementChild!;
    expect(first.querySelector('[role="status"]')).not.toBeNull();
    expect(first.nextElementSibling!.textContent).toBe('Page');
    // No notice is in the top bar: its height would count for the pinned bars.
    expect(target.querySelector('header [role="status"]')).toBeNull();
  });

  describe('for a scroll key', () => {
    /** The window gets the key from the element that has the focus. True if the page took it. */
    function press(key: string) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      (document.activeElement ?? document.body).dispatchEvent(event);
      return event.defaultPrevented;
    }
    /** A page of 2000 px in a `main` of 400 px. */
    function tallPage(target: Element) {
      const main = target.querySelector('main')!;
      Object.defineProperty(main, 'clientHeight', { value: 400 });
      Object.defineProperty(main, 'scrollHeight', { value: 2000 });
      return main;
    }

    it('scrolls the page while the bars are pinned and the focus is on no control', () => {
      const main = tallPage(render({ place: 'learn' }).target);
      expect(document.activeElement).toBe(document.body);
      expect(press('PageDown')).toBe(true);
      expect(main.scrollTop).toBe(350);
    });

    it('leaves the key to the browser when the focus is in the page', () => {
      const { target } = render({ place: 'learn' });
      const main = tallPage(target);
      target.querySelector<HTMLElement>('main h1')!.focus();
      expect(press('PageDown')).toBe(false);
      expect(main.scrollTop).toBe(0);
    });
  });

  it('has no "Skip to places" while the place bar is pinned', () => {
    const { target } = render({ place: 'learn' });
    expect(target.querySelector('.shell')!.getAttribute('data-pinned')).toBe('true');
    expect(target.textContent).not.toContain('Skip to places');
  });

  describe('when the bars take more than half of the viewport height', () => {
    beforeEach(() => {
      vi.stubGlobal('visualViewport', null);
      vi.stubGlobal('innerHeight', 600);
      // The top bar and the place bar: 2 times 200 px of 600 px.
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 360, 200),
      );
    });

    it('pins nothing, and "Skip to places" is the first link: it moves the focus to the first place', () => {
      const { target } = render({ place: 'script' });
      expect(target.querySelector('.shell')!.getAttribute('data-pinned')).toBe('false');
      const links = [...target.querySelectorAll('a')];
      expect(links.slice(0, 2).map((a) => a.textContent!.trim())).toEqual([
        'Skip to places',
        'Skip to content',
      ]);
      links[0]!.click();
      expect(document.activeElement).toBe(places(target)[0]);
      links[1]!.click();
      expect(document.activeElement).toBe(target.querySelector('main'));
    });

    it('leaves a scroll key to the browser: the document scrolls', () => {
      const { target } = render({ place: 'script' });
      (document.activeElement as HTMLElement | null)?.blur();
      const event = new KeyboardEvent('keydown', {
        key: 'PageDown',
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(target.querySelector('main')!.scrollTop).toBe(0);
    });

    it('has no "Skip to places" on desktop: the rail is the first part', () => {
      layout(true);
      const { target } = render({ place: 'script' });
      expect(target.textContent).not.toContain('Skip to places');
    });
  });
});
