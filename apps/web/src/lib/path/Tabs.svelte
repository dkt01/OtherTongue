<!-- The two paths. At the top on a wide screen, at the end of the page on a phone. -->
<script lang="ts">
  import { plainClick } from './plain-click';
  import { homePath, type Tab } from './routes';

  /** `tab` is `null` on a page that is in neither path, for example Settings. */
  let { tab, onpick }: { tab: Tab | null; onpick: (tab: Tab) => void } = $props();

  // Bead OtherTongue-6l7.69 adds the "Progress" tab.
  const TABS = [
    ['lessons', 'Lessons'],
    ['script', 'Script'],
  ] as const;
</script>

<nav class="tabs" aria-label="Main">
  {#each TABS as [key, name] (key)}
    <a
      class="tab"
      data-focus="tab-{key}"
      href={homePath({ tab: key, selected: null })}
      aria-current={tab === key ? 'page' : undefined}
      onclick={plainClick(() => onpick(key))}
    >
      {name}
    </a>
  {/each}
</nav>
