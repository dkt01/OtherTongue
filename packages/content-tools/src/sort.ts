/** One order for the IDs that the reports print, so that the output is the same on every run. */
const collator = new Intl.Collator('en', { numeric: true });

/** `A2` comes before `A10`. Two different texts are never equal. */
export function compareIds(a: string, b: string): number {
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}
