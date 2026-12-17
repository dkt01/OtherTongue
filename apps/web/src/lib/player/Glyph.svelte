<!--
  Telugu text, with its letter names while "Quiz letters as names" is on. `hidden` is true before
  the result of a script quiz: the glyph stays on screen, and assistive technology gets only the
  names (ADR-0010 section 5, rule 13; WCAG 2.5.3).
-->
<script lang="ts">
  let {
    script,
    names = null,
    hidden = false,
  }: { script: string; names?: string | null; hidden?: boolean } = $props();
</script>

<span lang="te" aria-hidden={hidden && names ? 'true' : undefined}>
  {script}
</span>
{#if names}<span class="names" lang="en">{names}</span>{/if}
