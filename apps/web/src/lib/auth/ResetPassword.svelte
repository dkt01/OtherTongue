<!--
  A new password from the mailed link (docs/specs/auth.md section 5.10). The caller takes the
  token from the address. It is in memory only, so a reload needs the link again.
-->
<script lang="ts">
  import { FORGOT_PATH } from '../path/routes';
  import { teluguLang } from '../telugu';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import BackLink from './BackLink.svelte';
  import { formError, type FormError } from './messages';
  import PageLink from './PageLink.svelte';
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
  /** The person of this device, if one is signed in. The link can be of another account. */
  const name = $derived(auth.status === 'signedIn' ? auth.user?.username : undefined);

  async function submit(): Promise<FormError[] | null> {
    if (!password) return [{ field: 'password', text: 'Enter a new password.' }];
    const result = await auth.resetPassword({ token: token!, new_password: password });
    if (!result.ok) return [formError(result.failure, 'reset', navigator.onLine)];
    ondone();
    return null;
  }
</script>

<!-- With a token, no "Update ready": its "Reload" would lose the token. -->
<AuthLayout title="Set a new password" {focusOnShow} notices={token ? 'needed' : 'all'}>
  {#if token}
    {#if name}
      <p class="notice">
        You are signed in as <span lang={teluguLang(name)}>{name}</span>. This link can be for
        another account. Then the app signs you in to that account.
      </p>
    {/if}
    <p>This signs you out on your other devices.</p>
    <AuthForm screen="reset" action="Set new password" busyText="Setting your password…" {submit}>
      {#snippet fields(errorFor)}
        <PasswordField
          label="New password"
          autocomplete="new-password"
          bind:value={password}
          error={errorFor('password')}
        />
      {/snippet}
    </AuthForm>
  {:else}
    <p>
      There is no form, because this page does not have the link from your email. A reload removes
      it. Open the link in your email again, or ask for a new one.
    </p>
  {/if}
  <p class="links">
    <PageLink href={FORGOT_PATH} {onnavigate}>Ask for a new link</PageLink>
    <BackLink {onnavigate} />
  </p>
</AuthLayout>
