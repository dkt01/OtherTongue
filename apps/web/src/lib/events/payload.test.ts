import { describe, expect, it } from 'vitest';
import { isValidPayload } from './payload';
import type { FeatureId } from './types';

/** A new `FeatureId` does not compile here until it has a key, and `payload.ts` must accept it. */
const FEATURES: Record<FeatureId, true> = { dictionary: true };

describe('the feature.unlocked payload check', () => {
  it.each(Object.keys(FEATURES))('accepts the feature %s', (feature) => {
    expect(isValidPayload('feature.unlocked', { feature })).toBe(true);
  });
});
