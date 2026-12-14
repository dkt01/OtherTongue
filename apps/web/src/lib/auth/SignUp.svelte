<!-- Create an account with an invite code (design/OtherTongue-uei.42, screen 8). -->
<script lang="ts">
  import { PRIVACY_PATH, SIGN_IN_PATH } from '../path/routes';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import Field from './Field.svelte';
  import { formError, type FormError } from './messages';
  import PageLink from './PageLink.svelte';
  import PasswordField from './PasswordField.svelte';
  import { clearSignUpDraft, signUpDraft as draft } from './sign-up-draft.svelte';

  let {
    focusOnShow,
    onnavigate,
    ondone,
  }: {
    focusOnShow: boolean;
    onnavigate: (path: string, username?: string) => void;
    ondone: () => void;
  } = $props();

  const auth = getAuth();

  async function submit(): Promise<FormError[] | null> {
    const empty: FormError[] = [];
    const { code, username, password, email } = draft;
    if (!code.trim()) empty.push({ field: 'invite_code', text: 'Enter your invite code.' });
    if (!username.trim()) empty.push({ field: 'username', text: 'Enter a username.' });
    if (!password) empty.push({ field: 'password', text: 'Enter a password.' });
    if (empty.length) return empty;
    const result = await auth.signUp({
      invite_code: code,
      username,
      password,
      email: email.trim() || null,
    });
    if (!result.ok) {
      return [formError(result.failure, 'signUp', navigator.onLine, username)];
    }
    clearSignUpDraft();
    ondone();
    return null;
  }
</script>

<AuthLayout title="Create your account" {focusOnShow}>
  <p>You need an invite code. Other Tongue is invite-only for now.</p>
  <AuthForm
    screen="signUp"
    action="Create account"
    busyText="Creating your account…"
    {submit}
    onsignin={(name) => onnavigate(SIGN_IN_PATH, name)}
  >
    {#snippet fields(errorFor)}
      <Field
        id="invite_code"
        label="Invite code"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        hint="From the person who invited you."
        required
        bind:value={draft.code}
        error={errorFor('invite_code')}
      />
      <Field
        id="username"
        label="Username"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        hint="3 to 32 letters or numbers, all from one alphabet. You can also use _, - and . between them."
        required
        bind:value={draft.username}
        error={errorFor('username')}
      />
      <PasswordField
        autocomplete="new-password"
        bind:value={draft.password}
        error={errorFor('password')}
      />
      <Field
        id="email"
        label="Email (optional)"
        type="email"
        autocomplete="email"
        hint="A verified email address lets you reset your password. You can add it later."
        bind:value={draft.email}
        error={errorFor('email')}
      />
      <p>
        <PageLink href={PRIVACY_PATH} {onnavigate}>How we keep your data (privacy note)</PageLink>
      </p>
    {/snippet}
  </AuthForm>
  <p>
    Do you have an account?
    <PageLink href={SIGN_IN_PATH} {onnavigate}>Sign in</PageLink>
  </p>
</AuthLayout>
