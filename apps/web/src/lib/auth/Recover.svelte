<!-- A new password with a recovery code (docs/specs/auth.md section 5.6). -->
<script lang="ts">
  import { plainClick } from '../path/plain-click';
  import { SIGN_IN_PATH } from '../path/routes';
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
  let username = $state(auth.user?.username ?? '');
  let code = $state('');
  let password = $state('');

  async function submit(): Promise<FormError[] | null> {
    const empty: FormError[] = [];
    if (!username.trim()) empty.push({ field: 'username', text: 'Enter your username.' });
    if (!code.trim()) empty.push({ field: 'code', text: 'Enter a recovery code.' });
    if (!password) empty.push({ field: 'password', text: 'Enter a new password.' });
    if (empty.length) return empty;
    const result = await auth.recover({ username, code, new_password: password });
    if (!result.ok) return [formError(result.failure, 'recover', navigator.onLine)];
    ondone();
    return null;
  }
</script>

<AuthLayout title="Use a recovery code" {focusOnShow}>
  <p>Set a new password with one of the codes that you saved. Each code works once.</p>
  <AuthForm screen="recover" action="Set new password" busyText="Setting your password…" {submit}>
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
      <Field
        id="code"
        label="Recovery code"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        hint="16 letters and numbers. You can leave out the dashes."
        required
        bind:value={code}
        error={errorFor('code')}
      />
      <PasswordField
        label="New password"
        autocomplete="new-password"
        hint="At least 12 characters. A short sentence works well."
        bind:value={password}
        error={errorFor('password')}
      />
    {/snippet}
  </AuthForm>
  <p class="links">
    <a class="button link" href={SIGN_IN_PATH} onclick={plainClick(() => onnavigate(SIGN_IN_PATH))}>
      Back to sign in
    </a>
  </p>
</AuthLayout>
