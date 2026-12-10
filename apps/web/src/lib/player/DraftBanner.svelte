<!--
  The banner of a draft lesson (ADR-0012 section 5). Plain text with an icon and a border: no
  alert, no live region and no focus.
-->
<script lang="ts">
  import Icon from './Icon.svelte';
  import { DRAFT_LESSON } from './messages';

  let { id }: { id?: string } = $props();
</script>

<p class="draft-banner" {id}><Icon name="info" /> <span>{DRAFT_LESSON}</span></p>
