/** A recorded or generated clip of one item, from the installed pack (ADR-0009 section 10). */
export interface Clip {
  /** The path of the file in its pack version folder. The service worker answers it offline. */
  url: string;
  /** False only for a human recording (ADR-0006 D10 rule 6). */
  synthetic: boolean;
}
