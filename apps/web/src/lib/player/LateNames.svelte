<!--
  Turned on late (ADR-0010 section 5, rule 13): the names and sounds of the items that the lesson
  has already presented. It shows once in a lesson. It is not a look-back and changes no outcome.
  No Telugu text is in the accessibility tree, because a quiz step can be open.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { ItemView } from './items';
  import { getLetterNaming } from './letter-names';
  import { AUDIO_FAILED, DRAFT_AUDIO, VOICE_KIND } from './messages';
  import PlayControl from './PlayControl.svelte';

  let { items }: { items: ItemView[] } = $props();

  const naming = getLetterNaming();
  const id = $props.id();
  let open = $state(false);
  let failures = $state(0);
  let list = $state<HTMLElement>();

  async function show() {
    open = true;
    await tick();
    list?.focus();
  }
</script>

<div class="late">
  {#if !open}
    <button type="button" class="btn link" onclick={show}>
      Show the letter names you have seen
    </button>
  {:else}
    <div role="group" aria-labelledby="{id}-title" tabindex="-1" bind:this={list}>
      <p id="{id}-title"><strong>Names and sounds from this lesson</strong></p>
      <p class="muted" id="{id}-draft">{DRAFT_AUDIO}, {VOICE_KIND}</p>
      <ul class="items">
        {#each items as item (item.ref)}
          {@const names = naming(item.script) ?? ''}
          <li>
            <span class="script" lang="te" aria-hidden="true">{item.script}</span>
            <span lang="en">{names}</span>
            <PlayControl
              named={{ item, names }}
              describedBy="{id}-draft"
              onfail={() => (failures += 1)}
            />
          </li>
        {/each}
      </ul>
      <p role="status">
        {#if failures > 0}
          {#key failures}<span>{AUDIO_FAILED}</span>{/key}
        {/if}
      </p>
    </div>
  {/if}
</div>
