import { hasOnlyKeys, ID, readSrsPayload, srsVersion } from '../srs/payload';
import { RELEASE_VERSION } from './release';
import { EVENT_VERSIONS, type EventType, type FeatureId, type SettingChange } from './types';

/**
 * The run-time payload checks of the events (docs/specs/progress.md section 2). The fold and
 * `appendEvent` both use them, so the fold skips exactly what the writer refuses.
 */

type Payload = Record<string, unknown> | undefined;

/** The one field of a payload that is exactly `{ [key]: string }` with a value that matches. */
function readText(payload: Payload, key: string, pattern: RegExp): string | null {
  if (!hasOnlyKeys(payload, [key])) return null;
  const value = payload?.[key];
  return typeof value === 'string' && pattern.test(value) ? value : null;
}

/** The `lessonId` of a `lesson.*` payload, or null if the payload is not exactly `{ lessonId }`. */
export const readLessonId = (payload: Payload) => readText(payload, 'lessonId', ID);

/** The `version` of a `release.seen` payload, or null if the payload is bad. */
export const readReleaseVersion = (payload: Payload) =>
  readText(payload, 'version', RELEASE_VERSION);

export const isOnboardingPayload = (payload: Payload): boolean => hasOnlyKeys(payload, []);

/** The `feature` of a `feature.unlocked` payload, or null if the payload is bad. */
export const readFeature = (payload: Payload) =>
  readText(payload, 'feature', /^dictionary$/) as FeatureId | null;

const SETTING_VALUES: Record<string, readonly unknown[]> = {
  dailyGoal: [0, 10, 20, 30],
  showDayCount: [true, false],
  dayNoteSeen: [true],
};

/** A `setting.changed` payload, or null if it is not exactly one setting with a listed value. */
export function readSetting(payload: Payload): SettingChange | null {
  const key = Object.keys(payload ?? {})[0] ?? '';
  if (!Object.hasOwn(SETTING_VALUES, key) || !hasOnlyKeys(payload, [key])) return null;
  return SETTING_VALUES[key]!.includes(payload![key]) ? (payload as SettingChange) : null;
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
    case 'release.seen':
      return readReleaseVersion(payload) !== null;
    case 'setting.changed':
      return readSetting(payload) !== null;
  }
}
