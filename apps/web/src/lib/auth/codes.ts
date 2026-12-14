/** The text of the recovery codes, for "Copy all" and "Download" (design screen 9). */
export const CODES_FILE = 'othertongue-recovery-codes.txt';

/** One code on each line, so that each one is easy to select. */
export const codesText = (codes: readonly string[]) => `${codes.join('\n')}\n`;

export const codesFile = (codes: readonly string[]) =>
  `Other Tongue recovery codes. Each code works once.\n\n${codesText(codes)}`;

/** For `beforeunload`: the browser asks the person before the page goes away. */
export function askBeforeLeave(event: BeforeUnloadEvent) {
  event.preventDefault();
  // Older browsers read only this.
  event.returnValue = true;
}

/** False if the browser has no clipboard or refuses, for example on a page with no HTTPS. */
export async function copyCodes(
  codes: readonly string[],
  clipboard: Pick<Clipboard, 'writeText'> | null | undefined = navigator.clipboard,
): Promise<boolean> {
  try {
    if (!clipboard) return false;
    await clipboard.writeText(codesText(codes));
    return true;
  } catch {
    return false;
  }
}
