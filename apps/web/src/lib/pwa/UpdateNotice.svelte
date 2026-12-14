<!--
  The "Update ready" notice (design/OtherTongue-uei.42, option C screen 14), under the masthead.
  Only the home screen has it, so it never shows during a lesson. It does not close by itself
  and does not take the focus. It hides while a request for new recovery codes runs, because
  "Reload" would lose the codes.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import Icon from '../player/Icon.svelte';
  import { noticeText } from './notice-text';
  import { appUpdate } from './update.svelte';

  /** `onlater`: the buttons go away, so the page moves the focus to its heading. */
  let { onlater }: { onlater: () => void } = $props();

  /** The empty status region is in the page first, then it gets its text, so it is announced. */
  let mounted = $state(false);
  const auth = getAuth();
  onMount(() => void tick().then(() => (mounted = true)));
  const shown = $derived(mounted && appUpdate.visible && !auth.renewingCodes);
  const text = $derived(noticeText(appUpdate.reloading));

  function later() {
    appUpdate.later();
    onlater();
  }
</script>

<div class:update={shown}>
  {#if shown}<Icon name="update" />{/if}
  <!-- Only the sentence is in the status region, not the buttons. After the tap it says "Reloading…". -->
  <p role="status">
    {#if shown}
      {#if text.lead}<strong>{text.lead}</strong>{/if}{text.rest}
    {/if}
  </p>
  {#if shown}
    <div class="update-actions">
      <button
        type="button"
        class="button primary"
        class:pending={appUpdate.reloading}
        onclick={() => appUpdate.reload()}
      >
        Reload
      </button>
      <button type="button" class="button" onclick={later}>Later</button>
    </div>
  {/if}
</div>
