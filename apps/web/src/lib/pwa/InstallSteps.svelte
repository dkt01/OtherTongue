<!--
  The install box of the lesson end screen, and the same words in Help and Settings (design/
  OtherTongue-6l7.36, option C, screens 8 to 13). `end` is the automatic prompt, with "Not now".
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import InstallSyncBox from '../sync/InstallSyncBox.svelte';
  import { askBrowserToInstall, installNow } from './install-now';
  import { INSTALL_INTRO } from './install-text';

  let {
    where,
    onnotnow,
    onbrowserdone,
  }: {
    where: 'end' | 'help';
    /** "Not now": the box goes away, and the page moves the focus to its next button. */
    onnotnow?: () => void;
    /** The browser dialog closed, accepted or not. */
    onbrowserdone?: () => void;
  } = $props();

  const auth = getAuth();
  const kind = $derived(installNow());
  let busy = $state(false);
  let gone = false;
  onDestroy(() => (gone = true));

  async function install() {
    if (busy) return;
    busy = true;
    await askBrowserToInstall();
    busy = false;
    if (!gone) onbrowserdone?.();
  }
  const btn = $derived(where === 'end' ? 'btn' : 'button');
</script>

<p>{INSTALL_INTRO}</p>
{#if kind === 'button'}
  <div class="install-actions">
    <button type="button" class="{btn} primary" disabled={busy} onclick={install}>Install</button>
    {#if where === 'end'}
      <button type="button" class="{btn} link" onclick={onnotnow}>Not now</button>
    {/if}
  </div>
{:else if kind === 'ios'}
  {#if auth.status === 'signedIn'}
    <InstallSyncBox />
  {:else}
    <p class="sync-note">
      Sign in to Other Tongue first. Then this page shows if your changes synced.
    </p>
  {/if}
  <ol class="install-steps" role="list">
    <li>
      <strong>Open the Share menu</strong>
      In Safari, it is in the toolbar or under the More button (…).
    </li>
    <li>
      <strong>Choose “Add to Home Screen”</strong>
      Scroll down in the menu if you do not see it.
    </li>
    <li>Press <strong class="inline">“Add”</strong>, then open Other Tongue from the new icon.</li>
  </ol>
  <p>
    The app on the home screen keeps its own data. Sign in again there with your username and
    password. Your synced progress comes back. Safari stays signed in: if other people use this
    device, sign out in Safari.
  </p>
  {#if where === 'end'}
    <div class="install-actions">
      <button type="button" class="{btn} link" onclick={onnotnow}>Not now</button>
    </div>
  {/if}
{:else if kind === 'menu'}
  <p>
    This page has no install button now. Look in the browser menu for “Install app” or “Add to Home
    screen”. In Safari on a Mac, choose File, then “Add to Dock”.
  </p>
  <p>
    If the menu has neither item, keep using Other Tongue here. Your progress syncs to your account
    when you are online.
  </p>
  <p>
    Is this page open inside another app, for example a chat app? If so, open it in Safari, Chrome
    or your usual browser, and install from there.
  </p>
{/if}
{#if where === 'end'}
  <p class="install-later">You can install later from Help or Settings.</p>
{/if}

<style>
  .install-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .install-steps {
    padding-inline-start: 1.25rem;
  }
  .install-steps strong:not(.inline) {
    display: block;
  }
</style>
