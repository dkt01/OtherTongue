/**
 * The settings of the learner that sync, as `setting.changed` events (docs/specs/progress.md
 * section 2.2). The event log is their only store. Import this module from a lazy chunk: it reads
 * the sync state, and the sync code is not in the first chunk.
 */
import { hasSynced } from '../onboarding/decide';
import type { EventLog } from './log';
import { readSetting } from './payload';
import { compareEvents, isKnown, parseOccurredAt, uniqueEvents } from './progress';
import type { LearnerSettings, SettingChange, UserEvent } from './types';

const DEFAULTS: LearnerSettings = { dailyGoal: 0, showDayCount: true, dayNoteSeen: false };

/** The event that gives each value now: the last one with the field, by `(occurredAt, id)`. */
function givingEvents(events: Iterable<UserEvent>): Map<string, UserEvent> {
  const found = new Map<string, UserEvent>();
  const known = [...uniqueEvents(events)].filter((e) => e.type === 'setting.changed' && isKnown(e));
  for (const e of known.sort(compareEvents)) {
    const change = readSetting(e.payload);
    if (change) found.set(Object.keys(change)[0]!, e);
  }
  return found;
}

/** Pure fold from events to the settings, with the default of each value that no event gives. */
export function learnerSettings(events: Iterable<UserEvent>): LearnerSettings {
  const settings = { ...DEFAULTS };
  for (const e of givingEvents(events).values()) Object.assign(settings, e.payload);
  return settings;
}

/** True if the log has a rejected event with a valid `dayNoteSeen` payload (rule 5). */
export function rejectedDayNote(events: Iterable<UserEvent>): boolean {
  for (const e of events) {
    if (!e.rejected || e.type !== 'setting.changed' || !isKnown(e)) continue;
    const change = readSetting(e.payload);
    if (change && 'dayNoteSeen' in change) return true;
  }
  return false;
}

/**
 * Stores one setting (rules 4 to 7). It writes nothing, and gives `null`, if the value is the
 * value now and the data of the account is ready. It also writes no second `dayNoteSeen`. The
 * data is ready with `dataHere` (a guest, or an account made in this page load) or when a sync of
 * the account ran to its end on this device. The new time is later than that of the event that
 * gives the value now, so the latest choice wins. The reads and the write are one transaction. It
 * rejects if the change is not valid or the database fails.
 */
export function saveSetting(
  log: EventLog,
  change: SettingChange,
  dataHere: boolean,
): Promise<UserEvent | null> {
  return log.append({ type: 'setting.changed', payload: change }, async (stored, now, db) => {
    // `append` checked the payload: it has exactly one field.
    const [field, value] = Object.entries(change)[0] as [keyof LearnerSettings, unknown];
    if (field === 'dayNoteSeen' && rejectedDayNote(stored)) return null;
    const last = givingEvents(stored).get(field);
    const current = last ? (last.payload as Partial<LearnerSettings>)[field] : DEFAULTS[field];
    if (current === value) {
      // The note is not a choice of the learner, so it never writes the same value again.
      if (field === 'dayNoteSeen' || dataHere || (await hasSynced(db))) return null;
    }
    if (!last) return now;
    const after = parseOccurredAt(last.occurredAt) + 1;
    return new Date(Math.max(Date.parse(now), after)).toISOString();
  });
}
