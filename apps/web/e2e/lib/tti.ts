// The numbers and the arithmetic of the time-to-interactive (TTI) budget (e2e/tti.spec.ts).
// docs/building.md, "TTI budget", says where the numbers come from.

/** The Chrome DevTools "Slow 4G" preset, with a CPU four times slower than the test machine. */
export const PROFILE = {
  latencyMs: 562.5,
  downloadBitsPerSecond: 1_440_000,
  uploadBitsPerSecond: 675_000,
  cpuSlowdown: 4,
} as const;

/** The median TTI of the runs must not be more than this. */
export const TTI_BUDGET_MS = 3500;
/** One slow run on a shared CI runner cannot move the median. */
export const RUNS = 5;
/** The page is quiet when no long task ends for this time. Lighthouse also uses 5 s. */
export const QUIET_MS = 5000;

/** Times in ms from the start of the navigation. */
export interface Marks {
  firstContentfulPaint: number;
  appRendered: number;
  /** 0 when there was no long task (a task of more than 50 ms). */
  lastLongTaskEnd: number;
}

/** The app is on screen and the main thread has no more long tasks. */
export function timeToInteractive(marks: Marks): number {
  return Math.max(marks.firstContentfulPaint, marks.appRendered, marks.lastLongTaskEnd);
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const upper = sorted[Math.floor(sorted.length / 2)];
  const lower = sorted[Math.floor((sorted.length - 1) / 2)];
  if (upper === undefined || lower === undefined) throw new Error('No values');
  return (lower + upper) / 2;
}
