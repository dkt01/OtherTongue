<script lang="ts">
  // Test component for src/lib/layout/pinned.ts: a layout with a header that is always there and
  // a place bar that the button shows or removes. No screen uses it.
  import { pinnedParts } from '../lib/layout/pinned';

  let header = $state.raw<HTMLElement>();
  let places = $state.raw<HTMLElement>();
  let showPlaces = $state(false);
  let pinned = $state(true);
</script>

<div
  data-testid="shell"
  {@attach pinnedParts(() => [header, places], { onChange: (next) => (pinned = next) })}
>
  <header bind:this={header}>Step</header>
  {#if showPlaces}<nav bind:this={places} aria-label="Places">Places</nav>{/if}
  <button type="button" onclick={() => (showPlaces = !showPlaces)}>Places</button>
  <output>{pinned ? 'pinned' : 'not pinned'}</output>
</div>
