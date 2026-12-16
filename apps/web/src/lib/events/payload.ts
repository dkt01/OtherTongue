import { hasOnlyKeys, ID, readSrsPayload, srsVersion } from '../srs/payload';
import { EVENT_VERSIONS, type EventType, type FeatureId } from './types';

/**
 * The run-time payload checks of the events (docs/specs/progress.md section 2). The fold and
 * `appendEvent` both use them, so the fold skips exactly what the writer refuses.
 */

/** The `feature` values of `feature.unlocked` v1. */
const FEATURES: Record<FeatureId, true> = { dictionary: true };

type Payload = Record<string, unknown> | undefined;

/** The `lessonId` of a `lesson.*` payload, or null if the payload is not exactly `{ lessonId }`. */
export function readLessonId(payload: Payload): string | null {
  if (!hasOnlyKeys(payload, ['lessonId'])) return null;
  const id = payload?.['lessonId'];
  return typeof id === 'string' && ID.test(id) ? id : null;
}

export const isOnboardingPayload = (payload: Payload): boolean => hasOnlyKeys(payload, []);

/** The `feature` of a `feature.unlocked` payload, or null if the payload is bad. */
export function readFeature(payload: Payload): FeatureId | null {
  if (!hasOnlyKeys(payload, ['feature'])) return null;
  const feature = payload?.['feature'];
  return typeof feature === 'string' && Object.hasOwn(FEATURES, feature)
    ? (feature as FeatureId)
    : null;
}

/** The `v` that the writer gives to this event. Only `srs.reviewed` has a v2. */
export function payloadVersion(type: EventType, payload: Payload): number {
  return type === 'srs.reviewed' && payload ? srsVersion(payload) : EVENT_VERSIONS[type];
}

/** True if `type` is a known type and the payload matches the schema of its version. */
export function isValidPayload(type: string, payload: Payload): boolean {
  if (!Object.hasOwn(EVENT_VERSIONS, type)) return false;
  switch (type as EventType) {
    case 'lesson.started':
    case 'lesson.completed':
    case 'lesson.reset':
      return readLessonId(payload) !== null;
    case 'srs.reviewed':
      return !!payload && readSrsPayload(payload, srsVersion(payload)) !== null;
    case 'onboarding.done':
      return isOnboardingPayload(payload);
    case 'feature.unlocked':
      return readFeature(payload) !== null;
  }
}
