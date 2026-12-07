/** Test helper: runs `read` in a reactive effect and collects each result. Returns the log and a stop function. */
export function observe<T>(read: () => T): { log: T[]; stop: () => void } {
  const log: T[] = [];
  const stop = $effect.root(() => {
    $effect(() => {
      log.push(read());
    });
  });
  return { log, stop };
}
