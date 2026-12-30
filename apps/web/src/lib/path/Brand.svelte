<!--
  The logo tile and the app name (docs/design-standard/components/navigation.md, "Logo tile"). The
  letter is the letter of the Telugu skin. It is a decoration: the name is the text.
-->
<script lang="ts">
  /** `quiet`: the name is not in view. A screen reader reads it. */
  let { quiet = false }: { quiet?: boolean } = $props();
</script>

<span class="brand">
  <span class="tile" aria-hidden="true"><span lang="te">అ</span></span>
  <span class={quiet ? 'visually-hidden' : 'app-name'}>Other Tongue</span>
</span>
