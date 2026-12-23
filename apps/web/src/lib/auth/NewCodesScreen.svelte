<!--
  Make a new set of recovery codes (docs/specs/auth.md section 5.6). The app shows the codes in
  place of this page (App.svelte). The server replaces the old set before it answers, so this page
  says that before the learner sends the form. The request goes on after the learner leaves: the
  auth store keeps it, and the form shows it on return.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Result } from './api';
  import { getAuth } from './auth.svelte';
  import AuthForm from './AuthForm.svelte';
  import ReportEntry from '../report/ReportEntry.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import BackLink from './BackLink.svelte';
  import HiddenUsername from './HiddenUsername.svelte';
  import { formError, offlineText, type FormError } from './messages';
  import PasswordField from './PasswordField.svelte';

  let { focusOnShow, onnavigate }: { focusOnShow: boolean; onnavigate: (path: string) => void } =
    $props();

  const auth = getAuth();
  const username = auth.user?.username ?? '';
  let password = $state('');
  const earlier = auth.unseenRenewal;
  let gone = false;
  onDestroy(() => (gone = true));

  async function show(request: Promise<Result<true>>): Promise<FormError[] | null> {
    const result = await request;
    // After the learner left, the next form shows the failure.
    if (!gone) auth.renewalShown();
    if (result.ok) return null;
    // With no session, the app then asks for a new sign-in in place of this page.
    if (result.failure.code === 'unauthenticated') await auth.refresh();
    return [formError(result.failure, 'newCodes', navigator.onLine)];
  }

  async function submit(): Promise<FormError[] | null> {
    if (!password) return [{ field: 'password', text: 'Enter your password.' }];
    // Nothing goes to the server, so the old codes still work.
    if (!navigator.onLine) return [{ field: null, text: offlineText('newCodes') }];
    return show(auth.renewCodes(password));
  }
</script>

<AuthLayout title="Make new recovery codes" {focusOnShow}>
  <p>
    A recovery code lets you set a new password if you forget yours. Make new codes if you lost your
    codes, or if you used most of them.
  </p>
  <p class="notice">
    We show the new codes once. Save them when they appear. If you do not see them, for example
    after a reload, make new codes again.
  </p>
  <AuthForm
    screen="newCodes"
    action="Make new codes"
    busyText="Making codes…"
    {submit}
    resume={earlier && (() => show(earlier))}
  >
    {#snippet fields(errorFor)}
      <HiddenUsername {username} />
      <PasswordField
        label="Current password"
        autocomplete="current-password"
        hint="Your old codes stop working when we make the new ones."
        bind:value={password}
        error={errorFor('password')}
      />
    {/snippet}
  </AuthForm>
  <p class="links">
    <BackLink {onnavigate} />
  </p>
  <ReportEntry place={{ screen: 'other' }} />
</AuthLayout>
