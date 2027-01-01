<!--
  Draws the open report form of one owner (form.svelte.ts). The form is a lazy chunk, which the
  service worker precaches, so it also opens offline. The draft ends with the form: at Close, with
  its owner, at sign-out and at a change of the account.
-->
<script lang="ts">
  import type { ReportForm } from './form.svelte';

  let { form }: { form: ReportForm } = $props();
</script>

{#if form.sheet}
  <form.sheet.Sheet place={form.sheet.place} onclose={() => void form.close()} />
{/if}
