<!--
  A new password from the mailed link (docs/specs/auth.md section 5.10). The caller takes the
  token from the address. It is in memory only, so a reload needs the link again.
-->
<script lang="ts">
  import { plainClick } from '../path/plain-click';
  import { FORGOT_PATH, SIGN_IN_PATH } from '../path/routes';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import { formError, type FormError } from './messages';
  import PasswordField from './PasswordField.svelte';

  let {
    token,
    focusOnShow,
    onnavigate,
    ondone,
  }: {
    token: string | null;
    focusOnShow: boolean;
    onnavigate: (path: string) => void;
    ondone: () => void;
  } = $props();

  const auth = getAuth();
  let password = $state('');

  async function submit(): Promise<FormError[] | null> {
    if (!password) return [{ field: 'password', text: 'Enter a new password.' }];
    const result = await auth.resetPassword({ token: token!, new_password: password });
    if (!result.ok) return [formError(result.failure, 'reset', navigator.onLine)];
    ondone();
    return null;
  }
</script>

<AuthLayout title="Set a new password" {focusOnShow}>
  {#if token}
    <p>This signs you out on your other devices.</p>
    <AuthForm screen="reset" action="Set new password" busyText="Setting your password…" {submit}>
      {#snippet fields(errorFor)}
        <PasswordField
          label="New password"
          autocomplete="new-password"
          hint="At least 12 characters. A short sentence works well."
          bind:value={password}
          error={errorFor('password')}
        />
      {/snippet}
    </AuthForm>
  {:else}
    <p>Open the link in your email again, or ask for a new one.</p>
  {/if}
  <p class="links">
    <a class="button link" href={FORGOT_PATH} onclick={plainClick(() => onnavigate(FORGOT_PATH))}>
      Ask for a new link
    </a>
    <a class="button link" href={SIGN_IN_PATH} onclick={plainClick(() => onnavigate(SIGN_IN_PATH))}>
      {auth.status === 'signedIn' ? 'Back to the app' : 'Back to sign in'}
    </a>
  </p>
</AuthLayout>
