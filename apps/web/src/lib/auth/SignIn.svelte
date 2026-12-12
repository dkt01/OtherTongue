<!--
  Sign in (design/OtherTongue-uei.42, screen 7). The links for a forgotten password come with
  bead OtherTongue-uei.45.
-->
<script lang="ts">
  import { plainClick } from '../path/plain-click';
  import { SETTINGS_PATH, SIGN_UP_PATH } from '../path/routes';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import Field from './Field.svelte';
  import { formError, type FormError } from './messages';
  import PasswordField from './PasswordField.svelte';

  let {
    focusOnShow,
    onnavigate,
    ondone,
  }: {
    focusOnShow: boolean;
    onnavigate: (path: string) => void;
    /** The learner is signed in. */
    ondone: () => void;
  } = $props();

  const auth = getAuth();
  /** A signed-in person is here after the session ended. */
  const again = auth.status === 'signedIn';
  let username = $state(auth.user?.username ?? '');
  let password = $state('');

  async function submit(): Promise<FormError | null> {
    if (!username.trim()) return { field: 'username', text: 'Enter your username.' };
    if (!password) return { field: 'password', text: 'Enter your password.' };
    const result = await auth.signIn(username, password);
    if (!result.ok) return formError(result.failure, 'signIn', navigator.onLine);
    ondone();
    return null;
  }
</script>

<AuthLayout title="Sign in" {focusOnShow}>
  <AuthForm screen="signIn" action="Sign in" busyText="Signing in…" {submit}>
    {#snippet fields(failure)}
      <Field
        id="username"
        label="Username"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        bind:value={username}
        error={failure?.field === 'username' ? failure.text : undefined}
      />
      <PasswordField
        autocomplete="current-password"
        bind:value={password}
        error={failure?.field === 'password' ? failure.text : undefined}
      />
    {/snippet}
  </AuthForm>
  <p>
    {#if again}
      <a
        class="button link"
        href={SETTINGS_PATH}
        onclick={plainClick(() => onnavigate(SETTINGS_PATH))}
      >
        Back to Settings
      </a>
    {:else}
      Have an invite code?
      <a
        class="button link"
        href={SIGN_UP_PATH}
        onclick={plainClick(() => onnavigate(SIGN_UP_PATH))}
      >
        Create an account
      </a>
    {/if}
  </p>
</AuthLayout>
