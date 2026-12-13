<!-- Sign in (design/OtherTongue-uei.42, screen 7). -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { plainClick } from '../path/plain-click';
  import { FORGOT_PATH, RECOVER_PATH, SETTINGS_PATH, SIGN_UP_PATH } from '../path/routes';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import Field from './Field.svelte';
  import { formError, type FormError } from './messages';
  import PasswordField from './PasswordField.svelte';

  let {
    prefill = '',
    focusOnShow,
    onnavigate,
    ondone,
  }: {
    /** The username of an account that the learner just made. */
    prefill?: string;
    focusOnShow: boolean;
    onnavigate: (path: string) => void;
    /** The learner is signed in. */
    ondone: () => void;
  } = $props();

  const auth = getAuth();
  /** A signed-in person is here after the session ended. */
  const again = auth.status === 'signedIn';
  let username = $state(auth.user?.username ?? untrack(() => prefill));
  let password = $state('');

  async function submit(): Promise<FormError[] | null> {
    const empty: FormError[] = [];
    if (!username.trim()) empty.push({ field: 'username', text: 'Enter your username.' });
    if (!password) empty.push({ field: 'password', text: 'Enter your password.' });
    if (empty.length) return empty;
    const result = await auth.signIn(username, password);
    if (!result.ok) return [formError(result.failure, 'signIn', navigator.onLine)];
    ondone();
    return null;
  }
</script>

<AuthLayout title="Sign in" {focusOnShow}>
  <AuthForm screen="signIn" action="Sign in" busyText="Signing in…" {submit}>
    {#snippet fields(errorFor)}
      <Field
        id="username"
        label="Username"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        required
        bind:value={username}
        error={errorFor('username')}
      />
      <PasswordField
        autocomplete="current-password"
        bind:value={password}
        error={errorFor('password')}
      />
    {/snippet}
  </AuthForm>
  <p class="links">
    <a class="button link" href={RECOVER_PATH} onclick={plainClick(() => onnavigate(RECOVER_PATH))}>
      Forgot password? Use a recovery code
    </a>
    <a class="button link" href={FORGOT_PATH} onclick={plainClick(() => onnavigate(FORGOT_PATH))}>
      Forgot password? Reset it by email
    </a>
  </p>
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
      Do you have an invite code?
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
