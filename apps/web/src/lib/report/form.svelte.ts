/**
 * The owner of one report form: the open sheet, and the draft in it. The lesson player has one for
 * all its screens, so the form and its draft stay when the lesson changes screen. Only a lazy chunk
 * can import this file: ReportEntry.svelte has its own copy of these steps for the screens of the
 * initial load. Call `createReportForm` while a component starts: the owner has an effect.
 */
import { tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { getAuth } from '../auth/auth.svelte';
import type { Place } from './report';

export function createReportForm() {
  const auth = getAuth();
  /** The button that is on screen now. */
  let button: HTMLButtonElement | undefined;
  let failed = $state(false);
  /** The open form: who opened it and where. */
  let opened = $state.raw<{
    Sheet: typeof import('./ReportSheet.svelte').default;
    userId: string;
    place: Place;
  } | null>(null);
  const signedIn = $derived(auth.status === 'signedIn' && !!auth.user);
  const shown = $derived(!!opened && signedIn && auth.user?.userId === opened.userId);
  // A sign-out or another account ends the draft, also if the same person comes back.
  $effect(() => {
    if (opened && !shown) opened = null;
  });

  /** `place` runs when the form has loaded: the screen can change while it loads. */
  async function open(place: () => Place) {
    const userId = auth.user?.userId;
    if (!userId) return;
    failed = false;
    try {
      const { default: Sheet } = await import('./ReportSheet.svelte');
      opened = { Sheet, userId, place: place() };
    } catch {
      failed = true;
    }
  }

  async function close() {
    if (!opened) return;
    opened = null;
    await tick();
    // Safari gives a pressed button no focus, so the dialog cannot return it.
    button?.focus();
  }

  /** For the button. A new screen can draw its button before the old one goes. */
  const attach: Attachment<HTMLButtonElement> = (node) => {
    button = node;
    return () => {
      if (button === node) button = undefined;
      // The alert of a failed load ends with the screen that showed it.
      failed = false;
    };
  };

  return {
    open,
    close,
    attach,
    /** For a screen with its own history: "Back" closes the form (player/history.ts). */
    isOpen: () => shown,
    get signedIn() {
      return signedIn;
    },
    /** True after the form did not load. */
    get failed() {
      return failed;
    },
    /** What to draw as the open form, or null. */
    get sheet() {
      return shown ? opened : null;
    },
  };
}

export type ReportForm = ReturnType<typeof createReportForm>;
