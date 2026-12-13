<!-- A link to another page of the app, with no page load. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { plainClick } from '../path/plain-click';

  let {
    href,
    onnavigate,
    children,
  }: { href: string; onnavigate: (path: string) => void; children: Snippet } = $props();
</script>

<a class="button link" {href} onclick={plainClick(() => onnavigate(href))}>{@render children()}</a>
