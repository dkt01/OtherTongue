// With "English" off, a lesson still shows the name of a letter ("long a"). Without it, a learner
// cannot tell a long vowel from a short one.
import { flushSync, mount, unmount } from 'svelte';
import { describe, expect, it } from 'vitest';
import ItemList from './ItemList.svelte';
import type { ItemView } from './items';
import WordCard from './WordCard.svelte';

const word: ItemView = {
  ref: 'te-amma',
  kind: 'word',
  script: 'అమ్మ',
  romanization: 'amma',
  otherRomanizations: [],
  iso: 'amma',
  meaning: 'mother',
  akshara: false,
  about: '',
};
const letter: ItemView = {
  ref: 'te-aa',
  kind: 'letter',
  script: 'ఆ',
  romanization: 'aa',
  otherRomanizations: [],
  iso: 'ā',
  meaning: 'long a',
  akshara: true,
  about: '',
};

function text(render: (target: HTMLElement) => Record<string, unknown>): string {
  const target = document.createElement('div');
  const component = render(target);
  flushSync();
  const shown = target.textContent ?? '';
  void unmount(component);
  return shown;
}

describe('with "English" off', () => {
  it('lists the name of a letter, and not the meaning of a word', () => {
    const shown = text((target) =>
      mount(ItemList, { target, props: { items: [word, letter], english: false } }),
    );
    expect(shown).toContain('long a');
    expect(shown).not.toContain('mother');
  });

  it.each([
    [letter, true],
    [word, false],
  ])('shows the name on a word card only for a letter', (item, named) => {
    const shown = text((target) =>
      mount(WordCard, {
        target,
        props: {
          item,
          display: 'show',
          romanization: true,
          english: false,
          sayAloud: false,
          sound: { on: false, voice: false },
        },
      }),
    );
    expect(shown.includes(item.meaning)).toBe(named);
  });
});
