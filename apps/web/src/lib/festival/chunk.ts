/**
 * The festival chunk (docs/specs/festivals.md section 10): the store, the notice and the last
 * line. It is a lazy chunk of its own. `page.svelte.ts` loads it only when the rule gives a
 * festival of the day. The service worker precaches it, so a festival day needs no network.
 */
import LastLine from './LastLine.svelte';
import Notice from './Notice.svelte';
import type { Parts } from './page.svelte';

export { hide, show } from './store.svelte';

/** The festival parts of a Home page. */
export const PARTS: Parts = { Notice, Last: LastLine };
