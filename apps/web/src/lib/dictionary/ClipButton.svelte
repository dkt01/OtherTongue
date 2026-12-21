<!--
  The play button of one pack clip (spec dictionary.md section 11.2, rules 3 to 6). This file loads
  on demand, with the audio code of the lesson player. No autoplay. The dictionary never speaks
  with the device voice, so this button shows only for an item that has a clip.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import { RECORDED_VOICE, SYNTHETIC_VOICE } from '../player/messages';
  import { createPlayPress } from '../player/play-press';
  import { playItem } from '../player/playback';
  import { createPressGuard, ignoreKeyRepeat } from '../player/press';
  import { SLOW_RATE } from '../player/speech';
  import type { Playable } from './entry';
  import { slow } from './slow.svelte';

  let { item, onfail }: { item: Playable; onfail: () => void } = $props();

  const accept = createPressGuard();
  const labelId = $props.id();
  let playing = $state(false);
  const player = createPlayPress(() => playItem(item, slow.on ? SLOW_RATE : 1), {
    played: () => {},
    failed: () => onfail(),
    playing: (value) => (playing = value),
  });
  onDestroy(() => player.destroy());

  function press(event: MouseEvent) {
    if (accept('play', event.detail)) player.press();
  }
</script>

<div class="audio">
  <button
    type="button"
    class="button play"
    aria-describedby={labelId}
    data-playing={playing || undefined}
    onkeydown={ignoreKeyRepeat}
    onclick={press}
  >
    <Icon name={playing ? 'stop' : 'speaker'} />
    <span>
      Play <span lang="te">{item.script}</span> (<span lang="te-Latn">{item.romanization}</span>)
    </span>
  </button>
  <span id={labelId} class="muted legend">
    {item.clip?.synthetic === false ? RECORDED_VOICE : SYNTHETIC_VOICE}
  </span>
</div>
