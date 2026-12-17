<!--
  The one-time notice of "Quiz letters as names" (design/OtherTongue-luy, option A, screen 1). It
  takes the place of the first step that shows Telugu letters. It is not a dialog.
-->
<script lang="ts">
  import DraftBanner from './DraftBanner.svelte';
  import Icon from './Icon.svelte';
  import { LETTER_NAMES_FAILED } from './messages';
  import { ignoreKeyRepeat } from './press';

  let {
    draft,
    failed,
    number,
    total,
    onchoose,
    onclose,
  }: {
    draft: boolean;
    /** The names did not load, so the choice was not made. */
    failed: boolean;
    number: number;
    total: number;
    onchoose: (useNames: boolean) => void;
    onclose: () => void;
  } = $props();
</script>

<header>
  <button type="button" class="btn close" aria-label="Leave lesson" onclick={onclose}>
    <Icon name="cross" />
  </button>
  <p class="count">Step <strong>{number}</strong> of {total}</p>
</header>
{#if draft}<DraftBanner />{/if}
<div class="plain-page">
  <h1 tabindex="-1">Learn letters by name?</h1>
  <p>
    This lesson teaches Telugu letters by their shape. If you cannot see the shape, use letter
    names. Each letter has a short name, for example “long aa”. You learn which sound goes with each
    name.
  </p>
  {#if failed}<p role="alert">{LETTER_NAMES_FAILED}</p>{/if}
  <!-- The same style: no choice is the main one. -->
  <div class="actions">
    <button type="button" class="btn" onkeydown={ignoreKeyRepeat} onclick={() => onchoose(true)}>
      Use letter names
    </button>
    <button type="button" class="btn" onkeydown={ignoreKeyRepeat} onclick={() => onchoose(false)}>
      Keep letters
    </button>
  </div>
  <p class="muted">
    You can change this later in Settings. Open the Reading section and find “Quiz letters as
    names”.
  </p>
</div>
