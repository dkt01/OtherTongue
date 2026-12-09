<!--
  The three switches. Each has a fixed name; `aria-pressed` and a mark give the state.
-->
<script lang="ts">
  import Icon from './Icon.svelte';

  export interface Helpers {
    romanization: boolean;
    english: boolean;
    sound: boolean;
  }

  let { helpers, ontoggle }: { helpers: Helpers; ontoggle: (name: keyof Helpers) => void } =
    $props();

  const NAMES: [keyof Helpers, string][] = [
    ['romanization', 'Romanization'],
    ['english', 'English'],
    ['sound', 'Sound'],
  ];
</script>

<div class="switches">
  {#each NAMES as [key, name] (key)}
    <button type="button" class="chip" aria-pressed={helpers[key]} onclick={() => ontoggle(key)}>
      <Icon name={helpers[key] ? 'check' : 'cross'} />
      {name}
    </button>
  {/each}
</div>
