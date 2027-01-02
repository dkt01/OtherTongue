<!--
  The one-time notice of "Quiz letters as names" (design/OtherTongue-luy, option A, screen 1). It
  takes the place of the first step that shows Telugu letters. It is a task page
  (docs/design-standard, chapter 6): the header of a step, the part that scrolls, and the action bar
  with the 2 answers. It is not a dialog.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import DraftBanner from './DraftBanner.svelte';
  import { showMessage } from './focus-in-view';
  import Icon from './Icon.svelte';
  import { LETTER_NAMES_FAILED } from './messages';
  import { ignoreKeyRepeat } from './press';
  import { scrollFromBar } from './reveal';

  let {
    draft,
    failures,
    number,
    total,
    onchoose,
    onclose,
    children,
  }: {
    draft: boolean;
    /**
     * The number of presses of "Use letter names" for which the names did not load. The choice was
     * not made. 0 before the first such press.
     */
    failures: number;
    /** The step that the notice takes the place of, from 1. The learner reached this step. */
    number: number;
    total: number;
    onchoose: (useNames: boolean) => void;
    onclose: () => void;
    /** The last item of the part that scrolls: "Report a problem". */
    children?: Snippet;
  } = $props();

  let scroller = $state<HTMLElement>();
</script>

<header>
  <button type="button" class="btn close" aria-label="Leave lesson" onclick={onclose}>
    <Icon name="cross" />
  </button>
  <progress
    max={total}
    value={number}
    aria-label={`Lesson progress: step ${number} of ${total} reached`}
  ></progress>
  <p class="count">Step <strong>{number}</strong> of {total}</p>
</header>

<!-- The part that scrolls. The heading and the text are in `.stim`, in one column. -->
<div class="panes" bind:this={scroller}>
  {#if draft}<DraftBanner />{/if}
  <div class="stim">
    <h1 class="task" tabindex="-1">Learn letters by name?</h1>
    <p>
      This lesson teaches Telugu letters by their shape. If you cannot see the shape, use letter
      names. Each letter has a short name, for example “long aa”. You learn which sound goes with
      each name.
    </p>
    <p class="muted">
      You can change this later in Settings. Open the Reading section. Find “Quiz letters as names”.
    </p>
    <!--
      The last text, directly above the answers. It is in the part that scrolls, so it does not
      change the height of the action bar. The learner pressed a button in the action bar, and
      this text can be out of view. So it scrolls into view when it comes, and the button stays in
      view where the 2 fit (`showMessage`). Each failed press gives a new alert, so a screen reader
      says the text again, and the text scrolls into view again.
    -->
    {#if failures > 0}
      {#key failures}<p role="alert" {@attach showMessage}>{LETTER_NAMES_FAILED}</p>{/key}
    {/if}
  </div>
  {@render children?.()}
</div>

<!-- The 2 answers have the same style: no answer is the main one. -->
<!-- svelte-ignore a11y_no_static_element_interactions (the keys only scroll, as in the browser) -->
<div class="abar" onkeydown={(event) => scrollFromBar(event, scroller)}>
  <div class="actions">
    <button
      type="button"
      class="btn grow"
      onkeydown={ignoreKeyRepeat}
      onclick={() => onchoose(true)}
    >
      Use letter names
    </button>
    <button
      type="button"
      class="btn grow"
      onkeydown={ignoreKeyRepeat}
      onclick={() => onchoose(false)}
    >
      Keep letters
    </button>
  </div>
</div>
