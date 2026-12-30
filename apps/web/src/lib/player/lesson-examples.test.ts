// The examples of a word in real-world fonts: which fonts show, and what a failed load says.
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import LessonExamples from './LessonExamples.svelte';

// The pack has no font file.
vi.mock('../packs/packs', () => ({ readPackFont: async () => undefined }));

let cleanup = () => {};
afterEach(() => cleanup());

function render(script: string, fonts: string[]) {
  const target = document.body.appendChild(document.createElement('main'));
  const app = mount(LessonExamples, { target, props: { script, fonts } });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return target;
}

const labels = (target: Element) =>
  [...target.querySelectorAll('li .muted')].map((label) => label.textContent);

describe('lesson examples', () => {
  it('shows nothing if it knows no font', () => {
    expect(render('అమ్మ', ['comic']).textContent).toBe('');
  });

  it('leaves out an unknown font ID', () => {
    expect(labels(render('అమ్మ', ['comic', 'ntr']))).toEqual(['Poster lettering']);
  });

  it('says that a font is not available, and keeps the text in the primary stack', async () => {
    const target = render('అమ్మ', ['ntr']);
    await vi.waitFor(() =>
      expect(labels(target)).toEqual(['Poster lettering (font not available)']),
    );
    const example = target.querySelector<HTMLElement>('.example')!;
    expect(example.textContent).toBe('అమ్మ');
    expect(example.lang).toBe('te');
    expect(example.style.fontFamily).toBe('var(--s-script-font)');
  });

  it('names the list with its heading', () => {
    const target = render('అమ్మ', ['ntr']);
    const id = target.querySelector('ul')!.getAttribute('aria-labelledby');
    expect(target.querySelector('h2')!.id).toBe(id);
    expect(target.querySelector('h2')!.textContent).toBe('The same word in other lettering');
  });

  it('says "words" for a phrase or a sentence', () => {
    const target = render('నాకు నీళ్ళు కావాలి', ['ntr']);
    expect(target.querySelector('h2')!.textContent).toBe('The same words in other lettering');
  });
});
