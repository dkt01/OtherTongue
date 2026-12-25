/**
 * The index build in short tasks (docs/specs/dictionary.md section 3). One long task blocks input,
 * and it was a large part of the blocking time of the dictionary screen on the reference phone
 * (docs/building.md).
 */
import { buildIndexSteps, type Index, type Language, type Lexeme } from './search';

/** A task ends after this long. The browser counts a task as long after 50 ms. */
const SLICE_MS = 30;

/** Ends the task. A message is not slowed down in a background tab, as a timer is. */
const nextTask = () =>
  new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });

export async function buildIndexInSlices(
  lexemes: readonly Lexeme[],
  lang: Language,
  now: () => number = () => performance.now(),
  pause: () => Promise<void> = nextTask,
): Promise<Index> {
  // The first slice starts in a new task: the caller did other work in this one.
  await pause();
  const steps = buildIndexSteps(lexemes, lang);
  let start = now();
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (now() - start >= SLICE_MS) {
      await pause();
      start = now();
    }
  }
}
