<!--
  The play button of one pack clip (spec dictionary.md section 11.2, rules 3 to 6). This file loads
  on demand, with the audio code of the lesson player. No autoplay. The dictionary never speaks
  with the device voice, so this button shows only for an item that has a clip.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { LANGUAGE } from '../packs/id';
  import Icon from '../player/Icon.svelte';
  import { RECORDED_VOICE, SYNTHETIC_VOICE } from '../player/messages';
  import { AUDIO_FAILED } from './entry';
  import { createPlayPress } from '../player/play-press';
  import { playItem } from '../player/playback';
  import { createPressGuard, ignoreKeyRepeat } from '../player/press';
  import { SLOW_RATE } from '../player/speech';
  import type { Playable } from './entry';
  import { slow } from './slow.svelte';

  let { item }: { item: Playable } = $props();

  const accept = createPressGuard();
  const labelId = $props.id();
  let playing = $state(false);
  /** The text of a failure, next to this button. The next press or a success clears it. */
  let failure = $state('');
  const player = createPlayPress(() => playItem(item, slow.on ? SLOW_RATE : 1), {
    played: () => (failure = ''),
    failed: () => (failure = AUDIO_FAILED),
    playing: (value) => (playing = value),
  });
  onDestroy(() => player.destroy());

  function press(event: MouseEvent) {
    if (!accept('play', event.detail)) return;
    failure = '';
    player.press();
  }
</script>

<div class="audio">
  <button
    type="button"
    class="button play"
    aria-describedby={labelId}
    aria-pressed={playing}
    data-playing={playing || undefined}
    onkeydown={ignoreKeyRepeat}
    onclick={press}
  >
    <Icon name={playing ? 'stop' : 'speaker'} />
    <span>
      Play <span lang={LANGUAGE}>{item.script}</span> (<span lang="{LANGUAGE}-Latn">
        {item.romanization}
      </span>)
    </span>
  </button>
  <span id={labelId} class="muted legend">
    {item.clip?.synthetic ? SYNTHETIC_VOICE : RECORDED_VOICE}
  </span>
  <!-- The region is on the page before the first press (spec section 11.2, rule 6). -->
  <span aria-live="polite" class="muted legend">{failure}</span>
</div>
