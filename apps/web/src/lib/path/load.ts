/** Everything the home screen shows, read from the device. It needs no network. */
import { getEventLog } from '../events/log';
import { rebuildProgress, type LessonProgress } from '../events/progress';
import { readCourseRows } from '../packs/startup';
import { findTeluguVoice } from '../player/voice';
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
  due: number;
}

/** Null if no content pack is installed. Rejects if the device storage fails. */
export async function loadHome(): Promise<HomeData | null> {
  const rows = await readCourseRows();
  if (!rows) return null;
  const events = await getEventLog().events();
  const course = buildCourse(rows);
  const progress = rebuildProgress(events).lessons;
  const completed = new Set(
    Object.values(progress)
      .filter((p) => p.everCompleted)
      .map((p) => p.lessonId),
  );
  const cards = schedule(events);
  const due = dueCards(cards, Date.now());
  let count = 0;
  if (due.length > 0) {
    const settings = getSettings();
    const [voice] = await Promise.all([findTeluguVoice(window.speechSynthesis), settings.ready]);
    const canPlay =
      settings.get('soundSteps') && voice && settings.get('voiceCheck')?.answer !== 'no';
    count = dueCount(due, rows, course, completed, canPlay);
  }
  return { course, progress, completed, inReview: new Set(cards.keys()), due: count };
}
