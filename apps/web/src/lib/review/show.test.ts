import { beforeEach, describe, expect, it } from 'vitest';
import { readShow, SHOW_KEY, writeShow } from './show';

describe('the choice to show romanization and English', () => {
  beforeEach(() => localStorage.clear());

  it('starts with both, and keeps the choice', () => {
    expect(readShow()).toEqual({ romanization: true, english: true });
    writeShow({ romanization: false, english: true });
    expect(readShow()).toEqual({ romanization: false, english: true });
  });

  it('shows both when the kept value is broken', () => {
    localStorage.setItem(SHOW_KEY, '{');
    expect(readShow()).toEqual({ romanization: true, english: true });
    localStorage.setItem(SHOW_KEY, 'null');
    expect(readShow()).toEqual({ romanization: true, english: true });
  });
});
