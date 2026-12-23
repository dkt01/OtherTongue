<!--
  Settings (design/OtherTongue-uei.42, screens 11 to 13). It has the sync state, the account and
  the colors: each other group or setting comes with the bead that builds it.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import '../auth/auth.css';
  import { getAuth } from '../auth/auth.svelte';
  import { heldReview, unsentCount } from '../auth/review-unsent';
  import { signOutQuestion, syncBlock } from '../auth/sign-out-text';
  import SignOutDialog from '../auth/SignOutDialog.svelte';
  import Masthead from '../path/Masthead.svelte';
  import '../path/path.css';
  import { plainClick } from '../path/plain-click';
  import { EMAIL_PATH, NEW_CODES_PATH, REVIEW_PATH, type Tab } from '../path/routes';
  import Tabs from '../path/Tabs.svelte';
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import ReportEntry from '../report/ReportEntry.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import SyncPanel from '../sync/SyncPanel.svelte';
  import { teluguLang } from '../telugu';
  import ColorsChoice from './ColorsChoice.svelte';
  import KeyboardChoice from './KeyboardChoice.svelte';
  import { getSettings } from './settings.svelte';

  let {
    focusOnShow,
    onnavigate,
    ontab,
    onsignout,
    onsearch,
    onhelp,
  }: {
    focusOnShow: boolean;
    onnavigate: (path: string) => void;
    ontab: (tab: Tab) => void;
    /** Before a sign-out: the sign-in page takes the place of this one and must take the focus. */
    onsignout: () => void;
    /** To the dictionary search field. */
    onsearch: () => void;
    onhelp: () => void;
  } = $props();

  const auth = getAuth();
  const settings = getSettings();
  const media = window.matchMedia('(min-width: 48rem)');
  let wide = $state(media.matches);
  let question = $state.raw<ReturnType<typeof signOutQuestion> | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  /** Sign-out waits while the unsent review answers go out. */
  let sending = $state(false);
  /** The person left this screen. */
  let gone = false;
  let heading: HTMLElement;
  let signOutButton: HTMLButtonElement;

  const name = $derived(auth.user?.username ?? '');

  onMount(() => {
    document.title = 'Settings - Other Tongue';
    if (focusOnShow) heading.focus();
    // The role can be new, or the app started with no network.
    void auth.refresh();
    // The tabs move on the page, so the focused one is a new element: focus it again.
    const relayout = async () => {
      const key = (document.activeElement as HTMLElement | null)?.dataset.focus;
      wide = media.matches;
      if (!key) return;
      await tick();
      document.querySelector<HTMLElement>(`[data-focus="${CSS.escape(key)}"]`)?.focus();
    };
    media.addEventListener('change', relayout);
    return () => {
      gone = true;
      media.removeEventListener('change', relayout);
    };
  });

  async function signOut() {
    question = null;
    busy = true;
    failed = false;
    onsignout();
    // On success, this page goes away.
    failed = !(await auth.signOut());
    busy = false;
    if (!failed) return;
    // The dialog is gone, with the focus that it had.
    await tick();
    signOutButton.focus();
  }

  async function askSignOut() {
    if (busy) return;
    busy = true;
    // Unsent review answers get one more try first (portal spec section 8, rule 13).
    const review = heldReview();
    sending = !!review && unsentCount(review.unsent) > 0;
    const left = await review?.sendAll();
    sending = false;
    const count = await auth.unsynced();
    busy = false;
    // No sign-out and no question on another screen.
    if (gone) return;
    if (count === 0 && !(left && unsentCount(left))) return signOut();
    question = signOutQuestion(
      count,
      syncBlock({
        online: navigator.onLine,
        expired: auth.expired,
        updateNeeded: updateNeeded.active,
      }),
      left,
    );
  }
</script>

<div class="path" class:wide>
  <a
    class="button skip"
    href="#content"
    onclick={plainClick(() => document.getElementById('content')?.focus())}
  >
    Skip to content
  </a>
  <Masthead current onsettings={() => heading.focus()} {onsearch} {onhelp} />
  {#if wide}<Tabs tab={null} onpick={ontab} />{/if}
  {#if updateNeeded.active}
    <UpdateNeededNotice />
  {:else}
    <UpdateNotice onlater={() => heading.focus()} />
  {/if}
  <main id="content" tabindex="-1">
    <div class="page">
      <h1 tabindex="-1" bind:this={heading}>Settings</h1>
      <SyncPanel {onnavigate} />
      <section class="group" aria-labelledby="account-title">
        <h2 id="account-title">Account</h2>
        <div class="setting">
          <span class="grow">
            <!-- The space is in the expression: the compiler trims one at a block edge. -->
            <strong>
              Signed in{name ? ' as ' : ''}<span lang={teluguLang(name)}>{name}</span>
            </strong>
          </span>
        </div>
        {#if auth.reviewer}
          <div class="setting">
            <span class="grow">
              <strong>Native speaker review</strong>
              <span class="hint">Answer questions about the Telugu. It needs a connection.</span>
            </span>
            <a
              class="button"
              href={REVIEW_PATH}
              onclick={plainClick(() => onnavigate(REVIEW_PATH))}
            >
              Review queue
            </a>
          </div>
        {/if}
        <div class="setting">
          <span class="grow">
            <strong>Email address</strong>
            <span class="hint">
              You need it to reset your password by email. The app does not show your address.
            </span>
          </span>
          <a class="button" href={EMAIL_PATH} onclick={plainClick(() => onnavigate(EMAIL_PATH))}>
            Add or change email
          </a>
        </div>
        <div class="setting">
          <span class="grow">
            <strong>Recovery codes</strong>
            <span class="hint">With a code, you can set a new password if you forget yours.</span>
          </span>
          <a
            class="button"
            href={NEW_CODES_PATH}
            onclick={plainClick(() => onnavigate(NEW_CODES_PATH))}
          >
            Make new codes
          </a>
        </div>
        <div class="setting">
          <span class="grow">
            <strong>Sign out</strong>
            <span class="hint">Removes your data from this device.</span>
          </span>
          <button
            bind:this={signOutButton}
            type="button"
            class="button"
            aria-disabled={busy ? 'true' : undefined}
            onclick={askSignOut}
          >
            Sign out
          </button>
        </div>
        <p class="muted" role="status">{sending ? 'Sending your Review answers…' : ''}</p>
        <p role="alert">{failed ? 'We could not sign you out. Try again.' : ''}</p>
      </section>
      <section class="group" aria-labelledby="device-title">
        <h2 id="device-title">This device</h2>
        <ColorsChoice />
        <KeyboardChoice />
        <!-- A lazy chunk, and the service worker precaches it, so that it works offline. After
             the choices, so that it adds no tab stop between "Sign out" and the first choice. -->
        {#await import('../pwa/InstallSetting.svelte') then { default: InstallSetting }}
          <InstallSetting onsteps={onhelp} />
        {/await}
      </section>
      <section class="group" aria-labelledby="reading-title">
        <h2 id="reading-title">Reading</h2>
        <div class="setting">
          <span class="grow">
            <label class="toggle">
              <input
                type="checkbox"
                checked={settings.get('quizLetterNames')}
                aria-describedby="letter-names-hint"
                onchange={(event) =>
                  void settings.set('quizLetterNames', event.currentTarget.checked)}
              />
              <strong>Quiz letters as names</strong>
            </label>
            <span class="hint" id="letter-names-hint">
              For screen readers: script quizzes give English letter names, for example “long aa”,
              in place of Telugu letters. This setting applies to this device only. Your progress
              records which answers used letter names.
            </span>
          </span>
        </div>
      </section>
    </div>
    <ReportEntry place={{ screen: 'settings' }} />
  </main>
  {#if !wide}<Tabs tab={null} onpick={ontab} />{/if}
  {#if question}
    <!-- The dialog returns the focus to "Sign out" when it closes. -->
    <SignOutDialog {question} oncancel={() => (question = null)} onconfirm={signOut} />
  {/if}
</div>
