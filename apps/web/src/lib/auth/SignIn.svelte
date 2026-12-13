<!-- Sign in (design/OtherTongue-uei.42, screen 7). -->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { FORGOT_PATH, RECOVER_PATH, SETTINGS_PATH, SIGN_UP_PATH } from '../path/routes';
  import type { Failure } from './api';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import Field from './Field.svelte';
  import { formError, type FormError } from './messages';
  import PageLink from './PageLink.svelte';
  import PasswordField from './PasswordField.svelte';

  let {
    prefill = '',
    problem,
    focusOnShow,
    onnavigate,
    ondone,
  }: {
    /** The username of an account that the learner just made. */
    prefill?: string;
    /** Why a new account is not signed in yet. It takes the focus. */
    problem?: Failure;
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
  let notice = $state<HTMLElement>();

  // It runs after the frame focused the heading.
  onMount(() => notice?.focus());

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
  {#if problem}
    <p class="notice" tabindex="-1" bind:this={notice}>
      {formError(problem, 'signIn', navigator.onLine).text}
    </p>
  {/if}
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
    <PageLink href={RECOVER_PATH} {onnavigate}>Forgot password? Use a recovery code</PageLink>
    <PageLink href={FORGOT_PATH} {onnavigate}>Forgot password? Reset it by email</PageLink>
  </p>
  <p>
    {#if again}
      <PageLink href={SETTINGS_PATH} {onnavigate}>Back to Settings</PageLink>
    {:else}
      Do you have an invite code?
      <PageLink href={SIGN_UP_PATH} {onnavigate}>Create an account</PageLink>
    {/if}
  </p>
</AuthLayout>
