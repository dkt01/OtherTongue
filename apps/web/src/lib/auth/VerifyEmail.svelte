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
  let status: HTMLElement;
  /** The box with the answer. It takes the focus, so a screen reader says it. */
  let answer = $state<HTMLElement>();

  $effect(() => answer?.focus());

  onMount(() => {
    if (current?.kind === 'ready') void verification?.run();
  });

  function tryAgain() {
    // The button goes away.
    status.focus();
    void verification?.run();
  }

  /** The network is back: no need to press the button. */
  function reconnected() {
    if (current?.kind === 'failed' && current.failure.code === 'network') void verification?.run();
  }
</script>

<svelte:window ononline={reconnected} />

<!-- With an unused token, no "Update ready": its "Reload" would lose the token. -->
<AuthLayout
  title="Verify your email address"
  {focusOnShow}
  notices={current && current.kind !== 'done' ? 'needed' : 'all'}
>
  <p role="status" tabindex="-1" bind:this={status}>
    {current?.kind === 'ready' || current?.kind === 'sending'
      ? 'Verifying your email address…'
      : ''}
  </p>
  {#if !current}
    <p>
      There is nothing to verify, because this page does not have the link from your email. A reload
      removes it. Open the link in your email again.
    </p>
  {:else if current.kind === 'done'}
    <p class="notice" tabindex="-1" bind:this={answer}>
      Your email address is verified. You can use it to reset your password.
    </p>
  {:else if current.kind === 'failed'}
    <div class="error-summary" tabindex="-1" bind:this={answer}>
      <Icon name="alert" />
      <div>{formError(current.failure, 'verify', navigator.onLine).text}</div>
    </div>
    {#if retry}
      <button type="button" class="button primary" onclick={tryAgain}>Try again</button>
    {:else}
      <p>
        If you opened this link before, the address can be verified already.
        {signedIn
          ? 'If not, ask for a new link.'
          : 'If not, sign in and add the address again in Settings.'}
      </p>
    {/if}
  {/if}
  <p class="links">
    {#if current?.kind === 'failed' && !retry && signedIn}
      <PageLink href={EMAIL_PATH} {onnavigate}>Get a new link</PageLink>
    {/if}
    <BackLink {onnavigate} />
  </p>
</AuthLayout>
