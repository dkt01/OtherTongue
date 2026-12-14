<!--
  Make a new set of recovery codes (docs/specs/auth.md section 5.6). The app shows the codes in
  place of this page (App.svelte). The server replaces the old set before it answers, so this page
  says that before the learner sends the form, and the browser asks before it leaves a request.
-->
<script lang="ts">
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import BackLink from './BackLink.svelte';
  import { askBeforeLeave } from './codes';
  import HiddenUsername from './HiddenUsername.svelte';
  import { formError, offlineText, type FormError } from './messages';
  import PasswordField from './PasswordField.svelte';

  let { focusOnShow, onnavigate }: { focusOnShow: boolean; onnavigate: (path: string) => void } =
    $props();

  const auth = getAuth();
  const username = auth.user?.username ?? '';
  let password = $state('');
  let sending = $state(false);

  async function submit(): Promise<FormError[] | null> {
    if (!password) return [{ field: 'password', text: 'Enter your password.' }];
    // Nothing goes to the server, so the old codes still work.
    if (!navigator.onLine) return [{ field: null, text: offlineText('newCodes') }];
    sending = true;
    const result = await auth.renewCodes(password);
    sending = false;
    if (result.ok) return null;
    // With no session, the app then asks for a new sign-in in place of this page.
    if (result.failure.code === 'unauthenticated') await auth.refresh();
    return [formError(result.failure, 'newCodes', navigator.onLine)];
  }

  function onbeforeunload(event: BeforeUnloadEvent) {
    if (sending) askBeforeLeave(event);
  }
</script>

<svelte:window {onbeforeunload} />

<!-- While the request runs, no "Update ready": its "Reload" would lose the codes. -->
<AuthLayout title="Make new recovery codes" {focusOnShow} notices={sending ? 'needed' : 'all'}>
  <p>
    A recovery code lets you set a new password if you forget yours. Make new codes if you lost your
    codes, or if you used most of them.
  </p>
  <p class="notice">
    Your old codes stop working when we make the new ones. We show the new codes only one time, so
    be ready to save them. If you do not see them, for example after a reload, make new codes again.
  </p>
  <AuthForm screen="newCodes" action="Make new codes" busyText="Making codes…" {submit}>
    {#snippet fields(errorFor)}
      <HiddenUsername {username} />
      <PasswordField
        label="Current password"
        autocomplete="current-password"
        bind:value={password}
        error={errorFor('password')}
      />
    {/snippet}
  </AuthForm>
  <p class="links">
    <BackLink {onnavigate} />
  </p>
</AuthLayout>
