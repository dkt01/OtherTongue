<!--
  Settings (design/OtherTongue-uei.42, screens 11 to 13, with the look of
  design/OtherTongue-cdta.1, option B, screen 13). It has the sync state, the group "Motivation",
  the account and the colors: each other group or setting comes with the bead that builds it. The
  groups are in the order of docs/design-standard/components/content.md. The page is below
  the place "You". It is a lazy chunk, and the service worker precaches it, so it opens offline.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import '../auth/auth.css';
  import { getAuth } from '../auth/auth.svelte';
  import { heldReview, unsentCount } from '../auth/review-unsent';
  import { signOutQuestion, syncBlock } from '../auth/sign-out-text';
  import SignOutDialog from '../auth/SignOutDialog.svelte';
  import PageShell from '../path/PageShell.svelte';
  import PathIcon from '../path/PathIcon.svelte';
  import type { ShellNav } from '../path/places';
  import { plainClick } from '../path/plain-click';
  import { EMAIL_PATH, NEW_CODES_PATH, REVIEW_PATH, YOU_PATH } from '../path/routes';
  import ReportEntry from '../report/ReportEntry.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import SyncPanel from '../sync/SyncPanel.svelte';
  import { teluguLang } from '../telugu';
  import ColorsChoice from './ColorsChoice.svelte';
  import AboutGroup from './AboutGroup.svelte';
  import FestivalsGroup from './FestivalsGroup.svelte';
  import KeyboardChoice from './KeyboardChoice.svelte';
  import MotivationGroup from './MotivationGroup.svelte';
  import { getSettings } from './settings.svelte';

  let {
    focusOnShow,
    onnavigate,
    nav,
    onsignout,
  }: {
    focusOnShow: boolean;
    onnavigate: (path: string) => void;
    nav: ShellNav;
    /** Before a sign-out: the sign-in page takes the place of this one and must take the focus. */
    onsignout: () => void;
  } = $props();

  const auth = getAuth();
  const settings = getSettings();
  let question = $state.raw<ReturnType<typeof signOutQuestion> | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  /** Sign-out waits while the unsent review answers go out. */
  let sending = $state(false);
  /** The sign-outs that failed. Each one gives the user a new event log with no page load. */
  let failures = $state(0);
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
    return () => {
      gone = true;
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
    // The practice store lost the settings of the group "Motivation": the group reads them again.
    failures += 1;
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

<!-- Settings is below "You", so that place is the current one. -->
<PageShell place="you" {nav}>
  <div class="page cards">
    <!-- The way back (docs/design-standard/components/navigation.md, "Way back"). -->
    <a class="button quiet" href={YOU_PATH} onclick={plainClick(() => onnavigate(YOU_PATH))}>
      <PathIcon name="back" />Back to You
    </a>
    <h1 tabindex="-1" bind:this={heading}>Settings</h1>
    <SyncPanel {onnavigate} />
    <MotivationGroup renewed={failures} />
    <FestivalsGroup {onnavigate} />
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
          <a class="button" href={REVIEW_PATH} onclick={plainClick(() => onnavigate(REVIEW_PATH))}>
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
          class="button danger"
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
        <InstallSetting onsteps={nav.openHelp} />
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
            For screen readers: script quizzes give English letter names, for example “long aa”, in
            place of Telugu letters. This setting applies to this device only. Your progress records
            which answers used letter names.
          </span>
        </span>
      </div>
    </section>
    <AboutGroup />
  </div>
  <ReportEntry place={{ screen: 'settings' }} />
  {#if question}
    <!-- The dialog returns the focus to "Sign out" when it closes. -->
    <SignOutDialog {question} oncancel={() => (question = null)} onconfirm={signOut} />
  {/if}
</PageShell>
