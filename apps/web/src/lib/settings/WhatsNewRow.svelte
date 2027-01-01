<!--
  The row "What's new" of the group "About" (docs/design-standard/components/content.md, "Settings
  group", rule 6; design/OtherTongue-6l7.271.3, option A, screen 5). It opens the popup
  with each release text of the build. This is an action of the learner, so the popup opens with no
  decision (docs/specs/whats-new.md section 5, "Settings").
-->
<script lang="ts">
  import type { Component } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import { ignoreKeyRepeat } from '../player/press';
  import { storeSeen } from '../whats-new/store';
  import type { PopupProps } from '../whats-new/visit.svelte';

  let { newest }: { newest: string } = $props();

  let button: HTMLButtonElement;
  /** The open popup, with the user who opened it. */
  let popup = $state.raw<{ Sheet: Component<PopupProps>; userId: string | undefined } | null>(null);
  let loading = false;

  async function show() {
    if (loading || popup) return;
    loading = true;
    const userId = getAuth().ownerId;
    try {
      // The precache has the chunk, so it loads also offline.
      const { default: Sheet } = await import('../whats-new/WhatsNewSheet.svelte');
      popup = { Sheet, userId };
    } catch (error) {
      // A failure shows nothing (feedback.md, "What's new", "States"). A press tries again.
      console.warn("what's new: cannot load the popup", error);
    }
    loading = false;
  }

  function close() {
    const userId = popup?.userId;
    popup = null;
    if (userId) storeSeen(userId, newest);
    // A browser can leave a pressed button with no focus, and the dialog would give it back to
    // the body element.
    button.focus();
  }
</script>

<div class="setting">
  <span class="grow">
    <strong>What's new</strong>
    <span class="hint">The changes in each version of the app.</span>
  </span>
  <!-- A held Enter on "Close" gives the focus back here: it must not open the popup again. -->
  <button
    bind:this={button}
    type="button"
    class="button"
    onkeydown={ignoreKeyRepeat}
    onclick={show}
  >
    Show what's new
  </button>
</div>
{#if popup}<popup.Sheet all onclose={close} />{/if}
