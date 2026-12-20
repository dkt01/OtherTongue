<!--
  Turned on late (ADR-0010 section 5, rule 13): the names and sounds of the items that the lesson
  has already presented. It shows once in a lesson. It is not a look-back and changes no outcome.
  No Telugu text is in the accessibility tree, because a quiz step can be open.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { ItemView } from './items';
  import { getLetterNaming } from './letter-names';
  import { getDeviceVoice } from './device-voice.svelte';
  import {
    AUDIO_FAILED,
    CLIP_RETRY,
    DRAFT_AUDIO,
    RECORDED_VOICE,
    SILENT_MODE_ADVICE,
    SYNTHETIC_VOICE,
    VOICE_KIND,
  } from './messages';
  import PlayControl from './PlayControl.svelte';
  import { isIosDevice } from './voice';

  let { items }: { items: ItemView[] } = $props();

  const naming = getLetterNaming();
  const id = $props.id();
  const voice = getDeviceVoice();
  const ios = isIosDevice(navigator);
  const shown = $derived(items.filter((item) => voice.canPlay(item)));
  /** The label of its kind describes each play button (as `VoiceNote` does). */
  function described(item: ItemView): string {
    if (!item.clip) return `${id}-draft${ios ? ` ${id}-silent` : ''}`;
    return `${id}-${item.clip.synthetic ? 'synthetic' : 'recorded'}`;
  }
  let open = $state(false);
  let failures = $state(0);
  /** The last failed press was a pack clip. */
  let clipFailed = $state(false);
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
      {#if shown.some((item) => item.clip?.synthetic === true)}
        <p class="muted" id="{id}-synthetic">{SYNTHETIC_VOICE}</p>
      {/if}
      {#if shown.some((item) => item.clip?.synthetic === false)}
        <p class="muted" id="{id}-recorded">{RECORDED_VOICE}</p>
      {/if}
      {#if shown.some((item) => !item.clip)}
        <p class="muted" id="{id}-draft">{DRAFT_AUDIO}, {VOICE_KIND}</p>
        {#if ios}<p id="{id}-silent" class="silent-mode">{SILENT_MODE_ADVICE}</p>{/if}
      {/if}
      <ul class="items">
        {#each items as item (item.ref)}
          {@const names = naming(item.script) ?? ''}
          <li>
            <span class="script" lang="te" aria-hidden="true">{item.script}</span>
            <span lang="en">{names}</span>
            <PlayControl
              named={{ item, names }}
              describedBy={described(item)}
              onfail={(clip) => {
                failures += 1;
                clipFailed = clip;
              }}
            />
          </li>
        {/each}
      </ul>
      <p role="status">
        {#if failures > 0}
          {#key failures}<span>{clipFailed ? CLIP_RETRY : AUDIO_FAILED}</span>{/key}
        {/if}
      </p>
    </div>
  {/if}
</div>
