<!--
  The route /review (docs/specs/review-portal.md section 8). The build names the chunk of this
  file `review-<hash>.js` (vite.config.ts), which has its own size budget and is not in the
  service worker precache.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import { unsentCount, unsentText } from '../auth/review-unsent';
  import { REVIEW_PATH } from '../path/routes';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import Blocks from './Blocks.svelte';
  import { loadQueue, saveAcceptance, type ReviewState } from './load';
  import Notice from './Notice.svelte';
  import { NOTICE_TITLE, PRIVACY_LINK, PRIVACY_REST, PRIVACY_WHO } from './notice';
  import QuestionSet from './QuestionSet.svelte';
  import ReloadButton from './ReloadButton.svelte';
  import ReviewFrame from './ReviewFrame.svelte';
  import { getOutbox } from './store.svelte';

  let { focusOnShow, onnavigate }: { focusOnShow: boolean; onnavigate: (path: string) => void } =
    $props();

  /** Part 2 has its own history entry, so "Back" comes back to the notice. */
  const PRIVACY_HASH = '#how-we-keep-your-data';

  const TITLES = {
    loading: 'Review',
    offline: 'You are offline',
    error: 'The queue did not load',
    notReviewer: 'You are not a reviewer',
    outdated: 'The terms changed',
    updateNeeded: 'The queue did not load',
    notice: NOTICE_TITLE,
    ready: 'Review queue',
  };

  const auth = getAuth();
  // It lives as long as the page, also while another page shows.
  const outbox = getOutbox();
  if (import.meta.env.MODE === 'e2e') window.otReviewOutbox = outbox;
  // `signIn` is no view: the app shows the sign-in page then.
  let view = $state.raw<Exclude<ReviewState, { kind: 'signIn' }> | null>(null);
  let busy = $state(false);
  let hash = $state(location.hash);
  let agreed = $state(false);
  let saving = $state(false);
  let failed = $state(false);
  let link = $state<HTMLAnchorElement>();
  let heading = $state<HTMLElement>();
  /** True after the person moved: then each new heading takes the focus. */
  let moved = untrack(() => focusOnShow);

  const queue = $derived(view?.kind === 'notice' || view?.kind === 'ready' ? view.queue : null);
  const privacy = $derived(queue !== null && hash === PRIVACY_HASH);
  /** The queue page shows "My answers". */
  let answers = $state(false);
  const pageTitle = $derived(
    view?.kind === 'ready' && answers ? 'My answers' : TITLES[view?.kind ?? 'loading'],
  );
  const title = $derived(privacy ? PRIVACY_LINK : pageTitle);
  const unsent = $derived(unsentCount(outbox.unsent));

  $effect(() => {
    document.title = `${title} - Other Tongue`;
  });

  function arrive(node: HTMLElement) {
    if (moved) node.focus();
  }

  /** True after a queue that said "accepted" let refused answers go again. */
  let resent = false;

  /**
   * The queue says that the terms are accepted, maybe in another tab, so the answers that waited
   * go. Once after a refusal: the two routes must not repeat each other with no end.
   */
  function termsAreAccepted(afterRefusal: boolean) {
    if (afterRefusal && resent) return;
    resent = afterRefusal;
    outbox.termsAccepted();
  }

  async function load() {
    if (busy) return;
    busy = true;
    const next = await loadQueue();
    // The session ended. The app shows the sign-in page, and this page again after the sign-in.
    // The error view is for a session check that does not confirm it.
    if (next.kind === 'signIn') await auth.refresh();
    busy = false;
    view = next.kind === 'signIn' ? { kind: 'error' } : next;
    if (next.kind === 'ready') termsAreAccepted(false);
  }

  /** Reads the queue again after a send. A failure keeps the page as it is. */
  async function readAgain(termsRefused: boolean) {
    const next = await loadQueue();
    if (next.kind === 'signIn') await auth.refresh();
    else if (next.kind === 'notice') {
      // The box is ticked again for the new agreement, and the notice takes the focus.
      if (view?.kind !== 'notice') agreed = false;
      moved = true;
      view = { ...next, changed: next.changed || termsRefused };
    } else if (next.kind !== 'offline' && next.kind !== 'error') {
      view = next;
      if (next.kind === 'ready') termsAreAccepted(termsRefused);
    }
  }

  function retry() {
    moved = true;
    void load();
  }

  async function agree() {
    if (saving || view?.kind !== 'notice') return;
    const asked = view.queue;
    moved = true;
    saving = true;
    failed = false;
    const saved = await saveAcceptance();
    if (saved === 'signIn') await auth.refresh();
    saving = false;
    if (saved === 'saved') {
      outbox.termsAccepted();
      view = { kind: 'ready', queue: { ...asked, terms: { ...asked.terms, accepted: true } } };
    } else if (saved === 'notReviewer' || saved === 'outdated' || saved === 'updateNeeded') {
      view = { kind: saved };
    } else {
      failed = true;
    }
  }

  function openPrivacy() {
    moved = true;
    history.pushState({ otReviewPrivacy: true }, '', PRIVACY_HASH);
    hash = PRIVACY_HASH;
    window.scrollTo(0, 0);
  }

  function closePrivacy() {
    if (history.state?.otReviewPrivacy) {
      history.back();
      return;
    }
    history.replaceState(null, '', REVIEW_PATH);
    void followHistory();
  }

  /** Shows the page of the address. Back from Part 2, the focus goes to the link that opened it. */
  async function followHistory() {
    moved = true;
    const wasPrivacy = privacy;
    hash = location.hash;
    if (!wasPrivacy || privacy) return;
    // The heading of the notice must not take the focus from the link.
    moved = false;
    await tick();
    moved = true;
    (link ?? heading)?.focus();
  }

  onMount(() => {
    // Before the first request of this user (rule 4).
    if (auth.user) outbox.seeUser(auth.user.userId);
    void load();
    return outbox.subscribe((event) => {
      if (event.type === 'notReviewer') {
        moved = true;
        view = { kind: 'notReviewer' };
      } else if (event.type !== 'items') {
        // QuestionSet reads the items again for `items`.
        void readAgain(event.type === 'terms');
      }
    });
  });

  function dismissLost() {
    outbox.dismissLost();
    heading?.focus();
  }
</script>

<!-- A new connection loads like "Try again": the new heading takes the focus. -->
<svelte:window onpopstate={followHistory} ononline={() => view?.kind === 'offline' && retry()} />

<ReviewFrame onlater={() => heading?.focus()} {onnavigate}>
  {#if outbox.lost}
    <div class="notice">
      <p role="alert">
        Another account signed in on this device. {unsentText(outbox.lost)} from the earlier account
        {unsentCount(outbox.lost) === 1 ? 'was' : 'were'} not sent.
      </p>
      <button type="button" class="button" onclick={dismissLost}>Close</button>
    </div>
  {/if}
  <!-- Always in the page, so that a screen reader says the text when it comes. -->
  <div role="alert">
    {#if updateNeeded.active && unsent > 0}
      <p class="notice">
        {unsentText(outbox.unsent)}
        {unsent === 1 ? 'is' : 'are'} not sent. Loading the new version of the app loses
        {unsent === 1 ? 'it' : 'them'}.
      </p>
    {/if}
  </div>
  {#if privacy && queue}
    <p>
      <button type="button" class="button" onclick={closePrivacy}>Back</button>
    </p>
    <h1 tabindex="-1" bind:this={heading} use:arrive>{PRIVACY_LINK}</h1>
    <Blocks blocks={PRIVACY_WHO} />
    {#if queue.contact_email}
      <p>
        Contact address: <a href="mailto:{queue.contact_email}">{queue.contact_email}</a>
      </p>
    {/if}
    <Blocks blocks={PRIVACY_REST} />
    <p>
      <button type="button" class="button" onclick={closePrivacy}>Back</button>
    </p>
  {:else}
    {#key view?.kind}
      <h1 tabindex="-1" bind:this={heading} use:arrive>{pageTitle}</h1>
    {/key}
    {#if view === null}
      <div class="skeleton" aria-hidden="true"></div>
      <div class="skeleton" aria-hidden="true"></div>
      <p class="muted" role="status">Loading…</p>
    {:else if view.kind === 'offline' || view.kind === 'error'}
      <p role="alert">
        {#if !busy}
          {view.kind === 'offline'
            ? 'Connect to the internet, then try again.'
            : 'Something went wrong. Try again in a moment.'}
        {/if}
      </p>
      <button
        type="button"
        class="button primary"
        aria-disabled={busy ? 'true' : undefined}
        onclick={retry}
      >
        Try again
      </button>
      <p class="muted" role="status">{busy ? 'Loading…' : ''}</p>
    {:else if view.kind === 'notReviewer'}
      <p>
        This page is for reviewers who check the Telugu. If you should have access, ask the admin of
        the project.
      </p>
    {:else if view.kind === 'updateNeeded'}
      <p>Load the new version of the app to continue.</p>
    {:else if view.kind === 'outdated'}
      <p>Reload the page to read the new terms.</p>
      <ReloadButton label="Reload" />
    {:else if view.kind === 'notice'}
      <Notice
        changed={view.changed}
        bind:agreed
        bind:link
        {saving}
        {failed}
        privacyHref="{REVIEW_PATH}{PRIVACY_HASH}"
        onprivacy={openPrivacy}
        onagree={agree}
      />
    {:else if view.kind === 'ready'}
      <QuestionSet
        bind:answers
        queue={view.queue}
        onqueue={() => void readAgain(false)}
        onrefused={(kind) => {
          moved = true;
          view = { kind };
        }}
      />
    {/if}
  {/if}
</ReviewFrame>

<style>
  a[href^='mailto:'] {
    color: var(--s-color-accent-text);
  }
</style>
