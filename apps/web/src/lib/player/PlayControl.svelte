<!--
  The plug-in point for audio. The app cannot play audio yet: the device voice is bead
  OtherTongue-6l7.158, with the "Draft audio" label of bead OtherTongue-6l7.160. That bead
  replaces the click handler and calls `onfail` only when playback fails. So a press now gives the
  playback failure state of ADR-0006 D12 rule 7.

  The name follows ADR-0006 D12 rule 5: in a quiz, "Play audio, item N", which gives no answer away.
  In a lesson step with both helpers off, the name is the Telugu word, and the meaning is the
  accessible description.
-->
<script lang="ts">
  import Icon from './Icon.svelte';
  import type { ItemView } from './items';

  let {
    item,
    hint = '',
    quizItem,
    onfail,
  }: {
    /** In a lesson step: the word in the name, with `hint` (romanization or meaning) after it. */
    item?: ItemView;
    hint?: string;
    /** In a quiz: the step number. */
    quizItem?: number;
    onfail: () => void;
  } = $props();

  const describe = $derived(!!item && !hint && !!item.meaning);
  const descriptionId = $props.id();
</script>

<button
  type="button"
  class="btn play"
  aria-describedby={describe ? descriptionId : undefined}
  onclick={onfail}
>
  <Icon name="speaker" />
  {#if item}
    <span>Play <span lang="te">{item.script}</span>{hint ? ` (${hint})` : ''}</span>
  {:else}
    Play audio, item {quizItem}
  {/if}
</button>
{#if item && describe}
  <!-- `hidden`: only the description reads it, not the page. -->
  <span id={descriptionId} hidden>{item.meaning}</span>
{/if}
