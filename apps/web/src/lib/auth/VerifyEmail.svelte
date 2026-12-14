<!--
  The page of the mailed verification link (docs/specs/auth.md section 5.9). It needs no session,
  because the link can open on another device. The caller takes the token from the address before
  this page sends it. A reload needs the link again.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { EMAIL_PATH } from '../path/routes';
  import Icon from '../player/Icon.svelte';
  import { getAuth } from './auth.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import BackLink from './BackLink.svelte';
  import { formError } from './messages';
  import PageLink from './PageLink.svelte';
  import { canRetry, type Verification } from './verification.svelte';

  let {
    verification,
    focusOnShow,
    onnavigate,
  }: {
    /** `null`: the address had no token. */
    verification: Verification | null;
    focusOnShow: boolean;
    onnavigate: (path: string) => void;
  } = $props();

  const auth = getAuth();
  const current = $derived(verification?.state);
  const signedIn = $derived(auth.status === 'signedIn' && !auth.expired);
  const retry = $derived(current !== undefined && canRetry(current));
  const badLink = $derived(current?.kind === 'failed' && current.failure.code === 'invalid_token');
  let status: HTMLElement;
  let retryButton = $state<HTMLButtonElement>();
  /** The box with the answer. It takes the focus, so a screen reader says it. */
  let answer = $state<HTMLElement>();
  /** True after a try that the learner did not ask for, with the focus elsewhere. */
  let quiet = $state(false);

  $effect(() => {
    if (!quiet) answer?.focus();
  });

  onMount(() => {
    if (current?.kind === 'ready') void verification?.run();
  });

  function tryAgain() {
    quiet = false;
    // The button goes away.
    status.focus();
    void verification?.run();
  }

  /** The network is back: no need to press the button. */
  function reconnected() {
    if (current?.kind !== 'failed' || current.failure.code !== 'network') return;
    const at = document.activeElement;
    // Only the focus on a part that goes away moves. Else the status line says the answer.
    if (at === status || at === retryButton || answer?.contains(at)) tryAgain();
    else {
      quiet = true;
      void verification?.run();
    }
  }
</script>

<svelte:window ononline={reconnected} />

<!-- With an unused token, no "Update ready": its "Reload" would lose the token. -->
<AuthLayout
  title="Verify your email address"
  {focusOnShow}
  notices={current && current.kind !== 'done' ? 'needed' : 'all'}
>
  <p
    role="status"
    tabindex="-1"
    bind:this={status}
    class:visually-hidden={quiet && current?.kind !== 'sending'}
  >
    {#if current?.kind === 'ready' || current?.kind === 'sending'}
      Verifying your email address…
    {:else if quiet && current?.kind === 'done'}
      Done. The address is verified.
    {:else if quiet && current?.kind === 'failed'}
      {formError(current.failure, 'verify', navigator.onLine).text}
    {/if}
  </p>
  {#if !current}
    <p>
      There is nothing to verify yet. Open the link in your email. If you reloaded this page, open
      the link again.
    </p>
  {:else if current.kind === 'done'}
    <p class="notice" tabindex="-1" bind:this={answer}>
      Your email address is verified. You can use it to reset your password.
    </p>
  {:else if current.kind === 'failed'}
    <div
      class="error-summary"
      role="group"
      aria-label="There is a problem"
      aria-describedby={badLink ? 'verify-error verify-next' : 'verify-error'}
      tabindex="-1"
      bind:this={answer}
    >
      <Icon name="alert" />
      <div id="verify-error">{formError(current.failure, 'verify', navigator.onLine).text}</div>
    </div>
    {#if retry}
      <button bind:this={retryButton} type="button" class="button primary" onclick={tryAgain}>
        Try again
      </button>
    {:else if badLink}
      <p id="verify-next">
        If you opened this link before, the address can be verified already.
        {signedIn
          ? 'If not, get a new link below.'
          : 'If not, sign in and add the address again in Settings.'}
      </p>
    {/if}
  {/if}
  <p class="links">
    {#if badLink && signedIn}
      <PageLink href={EMAIL_PATH} {onnavigate}>Get a new link</PageLink>
    {/if}
    <BackLink {onnavigate} />
  </p>
</AuthLayout>
