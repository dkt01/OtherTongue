<!--
  The helper switches. Each has a fixed name; `aria-pressed` and a mark give the state. The home
  screen has no "Sound" switch.
-->
<script lang="ts">
  import Icon from './Icon.svelte';

  export interface Helpers {
    romanization: boolean;
    english: boolean;
    sound: boolean;
  }

  let {
    helpers,
    ontoggle,
  }: {
    helpers: Omit<Helpers, 'sound'> & { sound?: boolean };
    ontoggle: (name: keyof Helpers) => void;
  } = $props();

  const NAMES: [keyof Helpers, string][] = [
    ['romanization', 'Romanization'],
    ['english', 'English'],
    ['sound', 'Sound'],
  ];
</script>

<div class="switches">
  {#each NAMES.filter(([key]) => helpers[key] !== undefined) as [key, name] (key)}
    <button
      type="button"
      class="chip"
      data-focus="switch-{key}"
      aria-pressed={helpers[key]}
      onclick={() => ontoggle(key)}
    >
      <Icon name={helpers[key] ? 'check' : 'cross'} />
      {name}
    </button>
  {/each}
</div>
