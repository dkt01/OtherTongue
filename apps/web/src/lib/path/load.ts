/** Everything the home screen shows, read from the device. It needs no network. */
import { getEventLog } from '../events/log';
import { rebuildProgress, type LessonProgress } from '../events/progress';
import type { UserEvent } from '../events/types';
import { readCourseRows } from '../packs/startup';
import { findTeluguVoice, usableVoice } from '../player/voice';
import type { VoiceCheck } from '../settings/definitions';
import { getSettings } from '../settings/settings.svelte';
import { dueCards, schedule } from '../srs/scheduler';
import { buildCourse, type Course } from './course';
import { dueCount } from './due';

export interface HomeData {
  course: Course;
  progress: Record<string, LessonProgress>;
  /** Lessons that were ever completed, also before a reset. */
  completed: Set<string>;
  /** Item refs that have a review card. */
  inReview: Set<string>;
  /**
   * The number of due reviews. It is a promise because it can wait for the voice list of the
   * device, and the course must not wait with it.
   */
  due: Promise<number>;
}

/** The course and the progress, from the pack rows and the event log. */
export function summarize(rows: readonly object[], events: readonly UserEvent[]) {
  const progress = rebuildProgress(events).lessons;
  // `everCompleted` stays true after a reset, and the fold skips rejected events and unknown
  // versions. So it is the "completed" test of docs/specs/spaced-repetition.md section 6, step 4.
  const completed = new Set(
    Object.values(progress)
      .filter((p) => p.everCompleted)
      .map((p) => p.lessonId),
  );
  const cards = schedule(events);
  return {
    course: buildCourse(rows),
    progress,
    completed,
    cards,
    inReview: new Set(cards.keys()),
  };
}

/**
 * "Sound steps" is on and the device voice is usable. It asks for the voice list only if the
 * settings allow sound, because the list can take 2 seconds.
 */
export async function canPlaySound(
  soundSteps: boolean,
  check: VoiceCheck | null,
  findVoice: () => Promise<boolean>,
): Promise<boolean> {
  if (!soundSteps || !usableVoice(true, check)) return false;
  return usableVoice(await findVoice(), check);
}

/** Null if no content pack is installed. Rejects if the device storage fails. */
export async function loadHome(): Promise<HomeData | null> {
  const rows = await readCourseRows();
  if (!rows) return null;
  const { cards, ...home } = summarize(rows, await getEventLog().events());
  const due = dueCards(cards, Date.now());
  const countDue = async () => {
    if (due.length === 0) return 0;
    const settings = getSettings();
    await settings.ready;
    const canPlay = await canPlaySound(settings.get('soundSteps'), settings.get('voiceCheck'), () =>
      findTeluguVoice(window.speechSynthesis),
    );
    return dueCount(due, rows, home.course, home.completed, canPlay);
  };
  return { ...home, due: countDue() };
}
