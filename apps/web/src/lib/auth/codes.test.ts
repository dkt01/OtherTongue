import { describe, expect, it, vi } from 'vitest';
import { codesFile, codesText, copyCodes } from './codes';

const CODES = ['AAAA-BBBB-CCCC-DDDD', 'EEEE-FFFF-GGGG-HHHH'];

describe('recovery codes', () => {
  it('puts one code on each line', () => {
    expect(codesText(CODES)).toBe('AAAA-BBBB-CCCC-DDDD\nEEEE-FFFF-GGGG-HHHH\n');
    expect(codesFile(CODES)).toContain(`Each code works once.\n\n${codesText(CODES)}`);
  });

  it('copies all codes', async () => {
    const writeText = vi.fn(async () => undefined);
    expect(await copyCodes(CODES, { writeText })).toBe(true);
    expect(writeText).toHaveBeenCalledExactlyOnceWith(codesText(CODES));
  });

  it('says when it cannot copy', async () => {
    const writeText = async () => Promise.reject(new DOMException('no', 'NotAllowedError'));
    expect(await copyCodes(CODES, { writeText })).toBe(false);
    expect(await copyCodes(CODES, null)).toBe(false);
  });
});
