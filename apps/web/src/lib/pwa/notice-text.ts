/** The words in the status region of the "Update ready" notice. */
export const RELOADING_TEXT = 'Reloading…';
export const READY_LEAD = 'Update ready.';
/** Starts with a space: the markup cannot keep a space between the bold lead and the rest. */
export const READY_REST = ' Reload to use the new version. Your progress is saved.';

/** While the page waits for the new worker, the region says so, so a screen reader announces it. */
export const noticeText = (reloading: boolean): { lead: string; rest: string } =>
  reloading ? { lead: '', rest: RELOADING_TEXT } : { lead: READY_LEAD, rest: READY_REST };
