/** Everything the home screen shows, read from the device. It needs no network. */
import { getEventLog } from '../events/log';
import { rebuildProgress, type LessonProgress } from '../events/progress';
import type { UserEvent } from '../events/types';
import { readCourseRows } from '../packs/startup';
import { findTeluguVoice, pickTeluguVoice, usableVoice } from '../player/voice';
import type { VoiceCheck } from '../settings/definitions';
import { getSettings } from '../settings/settings.svelte';
import { dueCount } from '../srs/due';
import { dueCards, schedule } from '../srs/scheduler';
import { buildCourse, type Course } from './course';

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
 * "Sound steps" is on and the device voice is usable. It asks for the voice only if "Sound steps"
 * is on, because the voice list can take 2 seconds.
 */
export async function canPlaySound(
  soundSteps: boolean,
  check: VoiceCheck | null,
  findVoice: () => Promise<string | null>,
): Promise<boolean> {
  return soundSteps && usableVoice(await findVoice(), check);
}

/** The Telugu voice that a lesson would use now, after the wait for the voice list. */
async function findVoiceURI(): Promise<string | null> {
  const synth = window.speechSynthesis;
  await findTeluguVoice(synth);
  return pickTeluguVoice(synth?.getVoices() ?? [])?.voiceURI ?? null;
}

/** Null if no content pack is installed. Rejects if the device storage fails. */
export async function loadHome(): Promise<HomeData | null> {
  const rows = await readCourseRows();
  if (!rows) return null;
  const events = await getEventLog().events();
  const { cards, ...home } = summarize(rows, events);
  const now = Date.now();
  const countDue = async () => {
    // With no due card, the answer does not wait for the settings or the voice.
    if (dueCards(cards, now).length === 0) return 0;
    const settings = getSettings();
    await settings.ready;
    const soundSteps = settings.get('soundSteps');
    const voice = await canPlaySound(soundSteps, settings.get('voiceCheck'), findVoiceURI);
    // No pack ships a clip yet (bead OtherTongue-6l7.53), so only the device voice plays.
    return dueCount(events, now, rows, { soundSteps, canPlay: () => voice });
  };
  return { ...home, due: countDue() };
}
