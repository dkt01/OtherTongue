/**
 * The one outbox of the page, with the real API and the signed-in user. Only the review chunk
 * imports this file: sign-out reaches it through `lib/auth/review-unsent.ts`.
 */
import { saveAnswer, saveComment } from '../api/client';
import { authApi } from '../auth/api';
import { getAuth } from '../auth/auth.svelte';
import { holdReview } from '../auth/review-unsent';
import { uuidv7 } from '../events/uuid';
import { createOutbox, type Outbox } from './outbox.svelte';

/** The browser asks before the page closes: the entries go with the page. */
function warn(event: BeforeUnloadEvent) {
  event.preventDefault();
  // Older browsers need this too.
  event.returnValue = '';
}

let shared: Outbox | undefined;

export function getOutbox(): Outbox {
  if (shared) return shared;
  const auth = getAuth();
  const outbox = createOutbox({
    saveAnswer: (key, body, signal) =>
      saveAnswer({ path: { client_answer_id: key }, body, signal }),
    saveComment: (key, body, signal) =>
      saveComment({ path: { client_comment_id: key }, body, signal }),
    async session() {
      const result = await authApi.session();
      if (result.ok) return result.value.user_id;
      return result.failure.code === 'unauthenticated' ? null : undefined;
    },
    currentUser: () => auth.user?.userId ?? null,
    sessionChanged: () => void auth.refresh(),
    newKey: uuidv7,
    // The listener is there only while there is something to lose.
    heldChanged(count) {
      if (count > 0) window.addEventListener('beforeunload', warn);
      else window.removeEventListener('beforeunload', warn);
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') outbox.releaseHeld();
  });
  window.addEventListener('online', () => outbox.online());
  holdReview(outbox);
  shared = outbox;
  return outbox;
}
