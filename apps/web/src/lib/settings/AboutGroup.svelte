<!--
  The group "About" of Settings, the last group of the page (docs/design-standard/components/content.md,
  "Settings group"). It holds the rows about the app itself.
-->
<script lang="ts">
  import { DATE_ORDERS_SENTENCE } from './about';
</script>

<section class="group" aria-labelledby="about-title">
  <h2 id="about-title">About</h2>
  <div class="setting">
    <span class="grow">
      <strong>Festival dates</strong>
      <span class="hint">{DATE_ORDERS_SENTENCE}</span>
    </span>
  </div>
</section>
