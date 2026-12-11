<!-- The two paths. At the top on a wide screen, at the end of the page on a phone. -->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import { plainClick } from './plain-click';
  import { homePath, type Tab } from './routes';

  let { tab, wide, onpick }: { tab: Tab; wide: boolean; onpick: (tab: Tab) => void } = $props();

  // Bead OtherTongue-6l7.69 adds the "Progress" tab.
  const TABS = [
    ['lessons', 'Lessons', 'list'],
    ['script', 'Script', 'letter'],
  ] as const;
</script>

<nav class="tabs" aria-label="Main">
  {#if wide}<span class="brand">Other Tongue</span>{/if}
  {#each TABS as [key, name, icon] (key)}
    <a
      class="tab"
      data-focus="tab-{key}"
      href={homePath({ tab: key, selected: null })}
      aria-current={tab === key ? 'page' : undefined}
      onclick={plainClick(() => onpick(key))}
    >
      <Icon name={icon} />
      {name}
    </a>
  {/each}
</nav>
