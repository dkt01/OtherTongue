<!-- "Slow all audio on this page" (ADR-0006 D12, rule 6). It loads with the play buttons. -->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import { slow } from './slow.svelte';
</script>

<button type="button" class="chip" aria-pressed={slow.on} onclick={() => (slow.on = !slow.on)}>
  <Icon name={slow.on ? 'check' : 'cross'} />
  Slow all audio on this page (0.75×)
</button>
