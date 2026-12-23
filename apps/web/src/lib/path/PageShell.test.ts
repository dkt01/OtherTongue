// The frame of a main page: the order of its parts on a phone and on desktop, the current place,
// the name of "You", and "Skip to places". A real browser checks the layout
// (e2e/places.spec.ts).
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PageShell from './PageShell.svelte';
import type { Place } from './places';

const sync = vi.hoisted(() => ({
  view: null as { short: string; newNotice: boolean; warn: boolean } | null,
}));
vi.mock('../sync/view', () => ({ syncView: () => sync.view }));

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
  const nav = { place: vi.fn(), help: vi.fn() };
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
    sync.view = { short: 'Offline', newNotice: false, warn: false };
    const you = places(render({ place: 'learn' }).target)[3]!;
    expect(you.querySelector('small')!.textContent).toBe('Offline');
    expect(you.getAttribute('aria-label')).toBe('You, Offline');
    expect(you.classList.contains('warn')).toBe(false);
  });

  it('marks a sync state that needs the learner, and a new notice', () => {
    sync.view = { short: 'Sign in', newNotice: true, warn: true };
    const you = places(render({ place: 'learn' }).target)[3]!;
    expect(you.getAttribute('aria-label')).toBe('You, Sign in, 1 new notice');
    expect(you.classList.contains('warn')).toBe(true);
    expect(you.querySelector('.newmark')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('gives a plain click to the app, and leaves a click with a modifier key to the browser', () => {
    const { target, nav } = render({ place: 'learn' });
    const script = places(target)[1]!;
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    script.dispatchEvent(plain);
    expect(nav.place).toHaveBeenCalledExactlyOnceWith('script');
    expect(plain.defaultPrevented).toBe(true);
    const inNewTab = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    inNewTab.preventDefault = vi.fn();
    script.dispatchEvent(inNewTab);
    expect(nav.place).toHaveBeenCalledTimes(1);
    expect(inNewTab.preventDefault).not.toHaveBeenCalled();
    target.querySelector<HTMLElement>('.help')!.click();
    expect(nav.help).toHaveBeenCalledTimes(1);
  });

  it('has "Skip to content" as the first link, and it moves the focus to the page', () => {
    const { target } = render({ place: 'learn' });
    const first = target.querySelector('a')!;
    expect(first.textContent!.trim()).toBe('Skip to content');
    first.click();
    expect(document.activeElement).toBe(target.querySelector('main'));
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

    it('pins nothing, and "Skip to places" moves the focus to the first place', () => {
      const { target } = render({ place: 'script' });
      expect(target.querySelector('.shell')!.getAttribute('data-pinned')).toBe('false');
      const links = [...target.querySelectorAll('a')];
      expect(links.slice(0, 2).map((a) => a.textContent!.trim())).toEqual([
        'Skip to content',
        'Skip to places',
      ]);
      links[1]!.click();
      expect(document.activeElement).toBe(places(target)[0]);
    });

    it('has no "Skip to places" on desktop: the rail is the first part', () => {
      layout(true);
      const { target } = render({ place: 'script' });
      expect(target.textContent).not.toContain('Skip to places');
    });
  });
});
