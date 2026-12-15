import { describe, expect, it } from 'vitest';
import { keyboardLanguages } from './languages';

describe('keyboardLanguages', () => {
  it('loads the Telugu module', async () => {
    const load = keyboardLanguages.te;
    expect(load).toBeDefined();
    const lang = await load!();
    expect(lang.layout.lang).toBe('te');
    expect(lang.composer.compose('క', 'ఇ')?.insert).toBe('ి');
    expect(lang.keyName('te-ka')).toBe('ka');
  });
});
