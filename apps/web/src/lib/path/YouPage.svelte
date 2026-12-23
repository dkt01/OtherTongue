<!--
  The page "You" (docs/design-standard/layout-navigation.md, "Places"): who is signed in, the sync
  state, and the ways to Settings and Help. No mockup draws this page (bead OtherTongue-cdta.6,
  question 4). It is a lazy chunk, and the service worker precaches it, so it opens offline.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import Icon from '../player/Icon.svelte';
  import ReportEntry from '../report/ReportEntry.svelte';
  import '../sync/sync.css';
  import { syncStore } from '../sync/store.svelte';
  import { syncView } from '../sync/view';
  import { teluguLang } from '../telugu';
  import PageShell from './PageShell.svelte';
  import type { ShellNav } from './places';
  import { plainClick } from './plain-click';
  import { HELP_PATH, SETTINGS_PATH } from './routes';

  let {
    focusOnShow,
    nav,
    onnavigate,
  }: {
    focusOnShow: boolean;
    nav: ShellNav;
    onnavigate: (path: string) => void;
  } = $props();

  const auth = getAuth();
  const name = $derived(auth.user?.username ?? '');
  const sync = $derived(syncView());
  let heading: HTMLElement;

  onMount(() => {
    document.title = 'You - Other Tongue';
    if (focusOnShow) heading.focus();
  });
</script>

<PageShell place="you" {nav}>
  <div class="page">
    <h1 tabindex="-1" bind:this={heading}>You</h1>
    <!-- The space is in the expression: the compiler trims one at a block edge. -->
    <p>Signed in{name ? ' as ' : ''}<strong lang={teluguLang(name)}>{name}</strong></p>
    <section aria-labelledby="you-sync">
      <h2 id="you-sync">Sync</h2>
      <!-- The same words as in Settings. The actions of a sync problem are there. -->
      {#if sync}
        <div class="syncpanel" class:warn={sync.warn}>
          <Icon name={sync.icon} />
          <span class="grow">
            <strong>{sync.line}</strong>
            <span>{sync.detail}</span>
          </span>
        </div>
      {:else if syncStore.failed}
        <p>We could not check the sync state. Close the app, then open it again.</p>
      {:else}
        <p>Checking the sync state…</p>
      {/if}
    </section>
    <section aria-labelledby="you-more">
      <h2 id="you-more">Settings and help</h2>
      <p class="ways">
        <a
          class="button"
          href={SETTINGS_PATH}
          onclick={plainClick(() => onnavigate(SETTINGS_PATH))}
        >
          Settings
        </a>
        <a class="button" href={HELP_PATH} onclick={plainClick(() => nav.help())}>Help</a>
      </p>
    </section>
  </div>
  <ReportEntry place={{ screen: 'other' }} />
</PageShell>
