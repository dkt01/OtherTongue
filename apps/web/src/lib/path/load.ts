/** Everything the home screen shows, read from the device. It needs no network. */
import { getEventLog } from '../events/log';
import {
  completedLessons,
  rebuildProgress,
  rejectedRelease,
  type LessonProgress,
  type Progress,
} from '../events/progress';
import type { UserEvent } from '../events/types';
import { homeFestival } from '../festival/page.svelte';
import { readCourseRows } from '../packs/startup';
import { findTeluguVoice, pickTeluguVoice, usableVoice } from '../player/voice';
import { noteView, pageView } from '../practice/bar.svelte';
import DayNote from '../practice/DayNote.svelte';
import { getPractice } from '../practice/store.svelte';
import TodayCard from '../practice/TodayCard.svelte';
import type { VoiceCheck } from '../settings/definitions';
import { getSettings } from '../settings/settings.svelte';
import { dueCount } from '../srs/due';
import { dueCards, schedule } from '../srs/scheduler';
import { buildCourse, type Course } from './course';

// The letters of the place Script and the card "Good to know" show after this code loaded. So
// their components are here, and not in the first load of the app.
export { default as GoodToKnow } from './GoodToKnow.svelte';
export { default as LetterGrid } from './LetterGrid.svelte';
export { scriptLetters } from './letters';
// The first load of home needs these too. So they are in its chunk, not in the first one.
export { syncedNow, tourNow } from '../onboarding/tour-now';
export { askOtherPlace, startVisit, type Popup, type Visit } from '../whats-new/visit.svelte';
/**
 * The notice and the last line of a festival day, if this page view of Learn or Script shows them,
 * or null (docs/specs/festivals.md section 6, rule 6). Reactive. `openedLink` names the link of
 * a festival part that opened the next page: after "Back", that link takes the focus.
 */
export { festivalNow, openedLink } from '../festival/page.svelte';

/**
 * The component of the note "New: days practiced" if the page view of Learn or Script shows it
 * now, or null (docs/specs/practice-days.md, section 6). Reactive. The top bar decides it when the
 * page view starts, because the note needs the day chip. The note stays until that page view ends.
 */
export const dayNoteNow = () => (noteView.due ? DayNote : null);

/**
 * The component of the "Today" card if 1 or more of its rows shows now, or null
 * (docs/design-standard/components/learning.md, '"Today" card', rules 2 and 3). Reactive. A row
 * shows when its chip shows. So the card is only in a page view that shows the chips, and it reads
 * the store of the chips. Learn on desktop shows the card.
 */
export const todayCardNow = () => (pageView.live && getPractice().view.card ? TodayCard : null);

export interface HomeData {
  course: Course;
  /** The log has `onboarding.done`. */
  onboardingDone: boolean;
  /** `releaseSeen` and `rejectedRelease` of the log (docs/specs/progress.md section 2.1). */
  releaseSeen: string | null;
  rejectedRelease: string | null;
  progress: Record<string, LessonProgress>;
  /** Answers by skill, from `rebuildProgress`. */
  skills: Progress['skills'];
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
  const { lessons: progress, onboardingDone, skills, releaseSeen } = rebuildProgress(events);
  const cards = schedule(events);
  return {
    course: buildCourse(rows),
    onboardingDone,
    releaseSeen,
    rejectedRelease: rejectedRelease(events),
    progress,
    skills,
    completed: completedLessons(progress),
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

/**
 * The events of the log. The practice store counts the days from the same read, so the page does
 * not read the log a second time (docs/specs/practice-days.md, section 8, rule 1). The store reads
 * the sync state before the events (section 7, rule 4).
 */
async function readEvents(): Promise<UserEvent[]> {
  const practice = getPractice();
  const start = await practice.begin();
  let events: UserEvent[] | null = null;
  try {
    events = await getEventLog().events();
    return events;
  } finally {
    practice.finish(start, events);
  }
}

/**
 * Null if no content pack is installed. Rejects if the device storage fails. `mark` is the mark of
 * the Home page that reads: each new mount of Home.svelte gives a new object. The page "You" gives
 * no mark.
 */
export async function loadHome(mark?: object): Promise<HomeData | null> {
  const reading = readCourseRows();
  // The rule for the day runs in this step, from the same read of the rows. The page content
  // paints after it, so a festival day has all its parts in the first paint, or none
  // (docs/specs/festivals.md section 6, rule 6). A read that fails gives no festival. Only the
  // first read of a Home page decides: a later read, after a sync or with a new pack, adds no
  // part to a page that is in view. A Home page with a new mark is a new page: the page after the
  // first-run tour decides again. The promise never rejects, so an error of a decoration does not
  // stop the lessons.
  const festival = homeFestival(
    reading.catch(() => undefined),
    mark,
  );
  const rows = await reading;
  if (!rows) return null;
  const events = await readEvents();
  await festival;
  const { cards, ...home } = summarize(rows, events);
  const now = Date.now();
  const countDue = async () => {
    // With no due card, the answer does not wait for the settings or the voice.
    if (dueCards(cards, now).length === 0) return 0;
    const settings = getSettings();
    await settings.ready;
    const soundSteps = settings.get('soundSteps');
    const hasVoice = await canPlaySound(soundSteps, settings.get('voiceCheck'), findVoiceURI);
    return dueCount(events, now, rows, { soundSteps, voiceCanSay: () => hasVoice });
  };
  return { ...home, due: countDue() };
}
