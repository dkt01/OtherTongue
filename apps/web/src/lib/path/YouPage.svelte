<!--
  The page "You" (docs/design-standard/layout-navigation.md, "Places"): who is signed in, the ways
  to Settings and Help, the sync state and the progress (ProgressPanel.svelte). No mockup draws this
  page (bead OtherTongue-cdta.6, question 4). It is a lazy chunk, and the service worker precaches
  it, so it opens offline. The progress comes from the device (you-data.ts).
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import Icon from '../player/Icon.svelte';
  import ReportEntry from '../report/ReportEntry.svelte';
  import '../sync/sync.css';
  import { syncStore } from '../sync/store.svelte';
  import { syncView } from '../sync/view';
  import { teluguLang } from '../telugu';
  import type { HomeData } from './load';
  import { mainNext } from './next';
  import PageShell from './PageShell.svelte';
  import type { ShellNav } from './places';
  import { plainClick } from './plain-click';
  import ProgressPanel from './ProgressPanel.svelte';
  import { HELP_PATH, SETTINGS_PATH } from './routes';
  import { readProgress } from './you-data';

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
  let problem = $state<HTMLElement>();

  let phase = $state<'loading' | 'error' | 'ready'>('loading');
  let data = $state.raw<HomeData | null>(null);
  /** The due reviews. Null until the count has loaded, and when it cannot load. */
  let due = $state<number | null>(null);
  /** The sync version of the events that the page shows. */
  let dataVersion = 0;

  function show(found: HomeData) {
    data = found;
    void found.due.then(
      (count) => {
        if (data === found) due = count;
      },
      (error: unknown) => console.warn('you: cannot count the due reviews', error),
    );
  }

  async function load(again = false) {
    dataVersion = syncStore.version;
    phase = 'loading';
    // "Try again" goes away while this loads, so the title takes the focus.
    if (again) heading.focus();
    try {
      show(await readProgress(again));
      phase = 'ready';
    } catch (error) {
      console.warn('you: cannot show the progress', error);
      phase = 'error';
      await tick();
      // The message takes the focus only after "Try again": a page that opens keeps it on the title.
      if (again) problem?.focus();
    }
  }

  // A sync can bring progress of another device. Read it with no loading state.
  $effect(() => {
    const version = syncStore.version;
    if (phase !== 'ready' || version === dataVersion) return;
    dataVersion = version;
    void readProgress(false)
      .then(show)
      .catch((error: unknown) => console.warn('you: cannot show the synced progress', error));
  });

  onMount(() => {
    document.title = 'You - Other Tongue';
    if (focusOnShow) heading.focus();
    void load();
  });
</script>

<PageShell place="you" {nav}>
  <!-- The progress is the last part, and the page is as tall as the screen until the progress is
       there. So no part moves on the screen when it arrives. -->
  <div class="page" class:tall={phase !== 'ready'}>
    <h1 tabindex="-1" bind:this={heading}>You</h1>
    <!-- The space is in the expression: the compiler trims one at a block edge. -->
    <p>Signed in{name ? ' as ' : ''}<strong lang={teluguLang(name)}>{name}</strong></p>
    <p class="ways">
      <a class="button" href={SETTINGS_PATH} onclick={plainClick(() => onnavigate(SETTINGS_PATH))}>
        Settings
      </a>
      <a class="button" href={HELP_PATH} onclick={plainClick(() => nav.help())}>Help</a>
    </p>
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
    <section aria-labelledby="you-progress">
      <h2 id="you-progress">Progress</h2>
      <p role="status">{phase === 'loading' ? 'Loading your progress…' : ''}</p>
      {#if phase === 'loading'}
        <div aria-hidden="true">
          <div class="skeleton"></div>
          <div class="skeleton"></div>
        </div>
      {:else if phase === 'error'}
        <h3 tabindex="-1" bind:this={problem}>Your progress could not load</h3>
        <p>Your progress is safe on this device. Connect to the internet, then try again.</p>
        <button type="button" class="button primary" onclick={() => void load(true)}>
          Try again
        </button>
      {:else if data && data.course.lessons.length === 0}
        <h3>No lessons yet</h3>
        <p>New lessons come with a content update.</p>
      {:else if data}
        <ProgressPanel
          {data}
          {due}
          hasNext={mainNext(data.course.lessons, data.completed) !== null}
        />
      {/if}
    </section>
  </div>
  <ReportEntry place={{ screen: 'other' }} />
</PageShell>
