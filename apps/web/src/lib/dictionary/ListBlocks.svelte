<!-- The 3 blocks of the word list while it loads. They are a decoration. -->
<script module lang="ts">
  /** When the fade of the blocks began, and when the last blocks went away. */
  let began = 0;
  let left = -Infinity;

  /** The screens put new blocks in the place of the loading page: the fade goes on. */
  function goOn(blocks: HTMLElement) {
    const now = performance.now();
    if (now - left > 500) began = now;
    blocks.style.setProperty('--_ran', `${began - now}ms`);
    return () => (left = performance.now());
  }
</script>

<script lang="ts">
  import './loading.css';
</script>

<div class="list-blocks" aria-hidden="true" {@attach goOn}>
  <div class="skeleton"></div>
  <div class="skeleton"></div>
  <div class="skeleton"></div>
</div>
