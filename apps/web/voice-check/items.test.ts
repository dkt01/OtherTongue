// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ITEMS } from './items';

// clips.js is `window.RATE_DATA = {…};`, written by spikes/tts/generate.py.
const source = readFileSync(new URL('../../../spikes/tts/clips.js', import.meta.url), 'utf8');
const clips = JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}') + 1)) as {
  items: { id: string; te: string; roman: string; en: string }[];
};

describe('the test items', () => {
  it('has 20 items with different ids: letters, words and lines', () => {
    expect(ITEMS).toHaveLength(20);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(20);
    expect(new Set(ITEMS.map((i) => i.kind))).toEqual(new Set(['letter', 'word', 'line']));
  });

  it('copies the words and lines from spikes/tts/clips.js', () => {
    for (const { kind, ...item } of ITEMS.filter((i) => i.kind !== 'letter')) {
      expect(clips.items, `${kind} item ${item.id}`).toContainEqual(item);
    }
  });
});
