import { describe, expect, it } from 'vitest';
import { draw, motifId, SLOTS, sprite } from './drawing';

const FILE = `<svg xmlns="http://www.w3.org/2000/svg">
  <symbol id="card" viewBox="0 0 120 120"><circle cx="60" cy="60" r="40" /></symbol>
  <symbol id="badge" viewBox="-10 -10 20 20"><circle class="f2" r="7.5" /></symbol>
  <symbol id="tile" viewBox="0 0 72 72"><path class="f1" d="M0 0h9" /><path class="l3" d="M0 9h9" /></symbol>
</svg>`;

describe('the drawings of a festival skin', () => {
  it('names the symbol of each slot in the page', () => {
    expect(SLOTS.map(motifId)).toEqual(['f-motif-card', 'f-motif-badge', 'f-motif-tile']);
  });

  it('makes one hidden element with the 3 symbols of a drawing file', () => {
    const holder = sprite(FILE)!;
    expect(holder.getAttribute('aria-hidden')).toBe('true');
    expect(holder.getAttribute('class')).toBe('f-sprite');
    const symbols = [...holder.querySelectorAll('symbol')];
    expect(symbols.map((symbol) => symbol.id)).toEqual(SLOTS.map(motifId));
    expect(symbols.map((symbol) => symbol.getAttribute('viewBox'))).toEqual([
      '0 0 120 120',
      '-10 -10 20 20',
      '0 0 72 72',
    ]);
    expect(holder.querySelector('#f-motif-tile')!.querySelectorAll('path')).toHaveLength(2);
    expect(holder.querySelector('#f-motif-badge circle')!.getAttribute('class')).toBe('f2');
  });

  it('gives no element for a file that lacks a symbol, or that is not SVG', () => {
    expect(sprite(FILE.replace('id="badge"', 'id="other"'))).toBeNull();
    expect(sprite('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toBeNull();
    expect(sprite('not a drawing')).toBeNull();
    expect(sprite('')).toBeNull();
  });

  it('draws one slot in an svg element', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    draw(FILE, 'tile')(svg);
    expect(svg.getAttribute('viewBox')).toBe('0 0 72 72');
    expect(svg.querySelectorAll('path')).toHaveLength(2);
    // A second drawing takes the place of the first one.
    draw(FILE, 'badge')(svg);
    expect(svg.getAttribute('viewBox')).toBe('-10 -10 20 20');
    expect(svg.querySelectorAll('path')).toHaveLength(0);
    expect(svg.querySelectorAll('circle')).toHaveLength(1);
  });

  it('leaves the element as it is for a file with no such symbol', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    draw('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'tile')(svg);
    expect(svg.hasAttribute('viewBox')).toBe(false);
    expect(svg.childNodes).toHaveLength(0);
  });
});
