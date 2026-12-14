<!--
  Add or change the email address (docs/specs/auth.md section 5.8). The API does not send the
  current address, so the page does not show it. The answer never says whether another account has
  the new address.
-->
<script module lang="ts">
  /** The typed address, in memory only: a new sign-in takes this page away for a moment. */
  let draft = { userId: '', email: '' };
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { teluguLang } from '../telugu';
  import { authApi } from './api';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import BackLink from './BackLink.svelte';
  import Field from './Field.svelte';
  import { formError, type FormError } from './messages';
  import PasswordField from './PasswordField.svelte';

  let { focusOnShow, onnavigate }: { focusOnShow: boolean; onnavigate: (path: string) => void } =
    $props();

  const auth = getAuth();
  const userId = auth.user?.userId ?? '';
  const username = auth.user?.username ?? '';
  // Another user of the device does not get the address.
  let email = $state(draft.userId === userId ? draft.email : '');
  $effect(() => {
    draft = { userId, email };
  });
  let password = $state('');
  /** The address of the last mail, or `null`: the form shows. */
  let sent = $state<string | null>(null);
  let answer = $state<HTMLElement>();

  async function submit(): Promise<FormError[] | null> {
    const address = email.trim();
    const empty: FormError[] = [];
    if (!address) empty.push({ field: 'email', text: 'Enter your email address.' });
    if (!password) empty.push({ field: 'password', text: 'Enter your password.' });
    if (empty.length) return empty;
    const result = await authApi.setEmail({ email: address, current_password: password });
    if (!result.ok) {
      // With no session, the app then asks for a new sign-in in place of this page.
      if (result.failure.code === 'unauthenticated') await auth.refresh();
      return [formError(result.failure, 'email', navigator.onLine)];
    }
    password = '';
    draft = { userId: '', email: '' };
    sent = address;
    await tick();
    // The button is gone, with the focus that it had.
    answer?.focus();
    return null;
  }

  async function again() {
    sent = null;
    await tick();
    document.getElementById('email')?.focus();
  }
</script>

<AuthLayout title="Your email address" {focusOnShow}>
  {#if sent !== null}
    <p class="notice" tabindex="-1" bind:this={answer}>
      We sent an email to <span lang={teluguLang(sent)}>{sent}</span>. Open the link in it to verify
      the address. The link works for 30 minutes. A newer email replaces the link in an older one.
    </p>
    <p>No email? Check your spam folder, or send it again.</p>
    <button type="button" class="button" onclick={again}>Send again or change the address</button>
  {:else}
    <p>
      With a verified email address, you can reset your password. We also warn you before we delete
      an account after 18 months with no sign-in.
    </p>
    <p>If you already have a verified address, we keep using it until you verify the new one.</p>
    <AuthForm screen="email" action="Send verification link" busyText="Sending…" {submit}>
      {#snippet fields(errorFor)}
        <!-- So that a password manager does not save the email address as the username. -->
        {#if username}
          <input
            class="visually-hidden"
            type="text"
            name="username"
            autocomplete="username"
            value={username}
            lang={teluguLang(username)}
            readonly
            tabindex="-1"
            aria-hidden="true"
          />
        {/if}
        <Field
          id="email"
          label="Email address"
          type="email"
          autocomplete="email"
          required
          bind:value={email}
          error={errorFor('email')}
        />
        <PasswordField
          label="Current password"
          autocomplete="current-password"
          bind:value={password}
          error={errorFor('password')}
        />
      {/snippet}
    </AuthForm>
  {/if}
  <p class="links">
    <BackLink {onnavigate} />
  </p>
</AuthLayout>
