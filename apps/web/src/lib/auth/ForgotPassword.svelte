<!--
  Ask for a reset email (docs/specs/auth.md section 5.10). The answer never says whether an
  account matches.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { RECOVER_PATH } from '../path/routes';
  import { authApi } from './api';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import BackLink from './BackLink.svelte';
  import Field from './Field.svelte';
  import { formError, type FormError } from './messages';
  import PageLink from './PageLink.svelte';
  import { resetRequestBody } from './reset';

  let { focusOnShow, onnavigate }: { focusOnShow: boolean; onnavigate: (path: string) => void } =
    $props();

  const auth = getAuth();
  /** A recovery code is for a person who must sign in. */
  const signedIn = $derived(auth.status === 'signedIn' && !auth.expired);
  let identifier = $state(auth.user?.username ?? '');
  let sent = $state(false);
  let answer = $state<HTMLElement>();

  async function submit(): Promise<FormError[] | null> {
    const body = resetRequestBody(identifier);
    if (!body) return [{ field: 'identifier', text: 'Enter your username or email address.' }];
    const result = await authApi.resetRequest(body);
    if (!result.ok) {
      const error = formError(result.failure, 'forgot', navigator.onLine);
      if (signedIn && result.failure.code === 'email_unavailable') {
        error.text = 'We cannot send email now. Try again later.';
      }
      return [error];
    }
    sent = true;
    await tick();
    // The button is gone, with the focus that it had.
    answer?.focus();
    return null;
  }
</script>

<AuthLayout title="Reset your password" {focusOnShow}>
  {#if sent}
    <p class="notice" tabindex="-1" bind:this={answer}>
      If an account matches and has a verified email address, we sent a link to that address. The
      link works for 30 minutes.
    </p>
    <p>No email? Check your spam folder{signedIn ? '' : ', or use a recovery code'}.</p>
  {:else}
    <p>We send a link to the verified email address of your account.</p>
    <AuthForm screen="forgot" action="Send the link" busyText="Sending…" {submit}>
      {#snippet fields(errorFor)}
        <Field
          id="identifier"
          label="Username or email address"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          required
          bind:value={identifier}
          error={errorFor('identifier')}
        />
      {/snippet}
    </AuthForm>
  {/if}
  <p class="links">
    {#if !signedIn}
      <PageLink href={RECOVER_PATH} {onnavigate}>Use a recovery code</PageLink>
    {/if}
    <BackLink {onnavigate} />
  </p>
</AuthLayout>
