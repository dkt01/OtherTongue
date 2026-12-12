import { describe, expect, it } from 'vitest';
import { noticeText, RELOADING_TEXT } from './notice-text';

describe('noticeText', () => {
  it('has the normal sentence before the tap', () => {
    const { lead, rest } = noticeText(false);
    expect(`${lead}${rest}`).toBe(
      'Update ready. Reload to use the new version. Your progress is saved.',
    );
  });

  it('says "Reloading…" after the tap, so the status region changes', () => {
    expect(noticeText(true)).toEqual({ lead: '', rest: RELOADING_TEXT });
    expect(noticeText(true)).not.toEqual(noticeText(false));
  });
});
