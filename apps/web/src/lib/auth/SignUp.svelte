<!-- Create an account with an invite code (design/OtherTongue-uei.42, screen 8). -->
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
    ondone: () => void;
  } = $props();

  const auth = getAuth();
  let code = $state('');
  let username = $state('');
  let password = $state('');
  let email = $state('');

  async function submit(): Promise<FormError | null> {
    if (!code.trim()) return { field: 'invite_code', text: 'Enter your invite code.' };
    if (!username.trim()) return { field: 'username', text: 'Enter a username.' };
    if (!password) return { field: 'password', text: 'Enter a password.' };
    const result = await auth.signUp({
      invite_code: code,
      username,
      password,
      email: email.trim() || null,
    });
    if (!result.ok) return formError(result.failure, 'signUp', navigator.onLine);
    ondone();
    return null;
  }
</script>

<AuthLayout title="Create your account" {focusOnShow}>
  <p>You need an invite code. Other Tongue is invite-only for now.</p>
  <AuthForm screen="signUp" action="Create account" busyText="Creating your account…" {submit}>
    {#snippet fields(failure)}
      <Field
        id="invite_code"
        label="Invite code"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        hint="From the person who invited you."
        bind:value={code}
        error={failure?.field === 'invite_code' ? failure.text : undefined}
      />
      <Field
        id="username"
        label="Username"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        hint="3 to 32 letters or numbers, all from one alphabet. You can also use _ - and . between them."
        bind:value={username}
        error={failure?.field === 'username' ? failure.text : undefined}
      />
      <PasswordField
        autocomplete="new-password"
        hint="At least 12 characters. A short sentence works well."
        bind:value={password}
        error={failure?.field === 'password' ? failure.text : undefined}
      />
      <Field
        id="email"
        label="Email (optional)"
        type="email"
        autocomplete="email"
        hint="A verified email address lets you reset your password. You can add it later."
        bind:value={email}
        error={failure?.field === 'email' ? failure.text : undefined}
      />
    {/snippet}
  </AuthForm>
  <p>
    Have an account?
    <a class="button link" href={SIGN_IN_PATH} onclick={plainClick(() => onnavigate(SIGN_IN_PATH))}>
      Sign in
    </a>
  </p>
</AuthLayout>
