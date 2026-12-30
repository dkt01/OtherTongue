<!--
  The sync state at the top of Settings, and the notice for changes that could not sync
  (design/OtherTongue-uei.42, screen 12; docs/design-standard/components/feedback.md, "Sync
  panel").
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import { plainClick } from '../path/plain-click';
  import { SIGN_IN_PATH } from '../path/routes';
  import Icon from '../player/Icon.svelte';
  import { syncStore } from './store.svelte';
  import './sync.css';
  import { syncView } from './view';
  import { rejectedWords } from './words';

  let { onnavigate }: { onnavigate: (path: string) => void } = $props();

  const auth = getAuth();
  const view = $derived(syncView());
  const notice = $derived(view?.rejected ? rejectedWords(view.rejected) : null);
  let line = $state<HTMLElement>();
  let failed = $state(false);

  /** The notice and its button go away, so the focus moves to the line that stays. */
  async function gotIt() {
    failed = false;
    try {
      await syncStore.acknowledge();
    } catch (error) {
      console.warn('sync: cannot close the notice', error);
      failed = true;
      return;
    }
    await tick();
    line?.focus();
  }
</script>

<section class="group" aria-labelledby="sync-title">
  <h2 id="sync-title">Sync</h2>
  {#if view}
    <div class="syncpanel" class:synced={view.state === 'synced'}>
      <Icon name={view.icon} />
      <span class="grow">
        <strong>{view.line}</strong>
        <span>{view.detail}</span>
      </span>
      {#if auth.expired}
        <a
          class="button primary"
          href={SIGN_IN_PATH}
          onclick={plainClick(() => onnavigate(SIGN_IN_PATH))}
        >
          Sign in
        </a>
      {/if}
    </div>
    {#if notice && view.newNotice}
      <div class="syncpanel">
        <Icon name="alert" />
        <span class="grow" id="sync-rejected">
          <strong>{notice.title}</strong>
          <span>{notice.text}</span>
        </span>
        <button type="button" class="button" aria-describedby="sync-rejected" onclick={gotIt}>
          Got it
        </button>
      </div>
      <p role="alert">{failed ? 'We could not save that. Try again.' : ''}</p>
    {:else if notice}
      <p class="after" bind:this={line} tabindex="-1">{notice.after}</p>
    {/if}
  {:else if syncStore.failed}
    <p>We could not check the sync state. Close the app, then open it again.</p>
  {:else}
    <p>Checking the sync state…</p>
  {/if}
</section>
