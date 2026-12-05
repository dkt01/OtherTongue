<script lang="ts">
  import { graphemes } from './lib/telugu';

  const word = 'అమ్మ';
  const parts = graphemes(word);
</script>

<main>
  <h1>Other Tongue</h1>
  <p>Learn real-world Telugu. This is the Phase 0 app shell.</p>
  <p>
    <span lang="te">{word}</span> (amma, "mother") has {parts.length} written units:
    {#each parts as part, i (i)}
      <span lang="te" class="unit">{part}</span>
    {/each}
  </p>
</main>

<style>
  main {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.5rem;
  }
  p {
    color: var(--muted);
  }
  .unit {
    padding: 0 0.25rem;
    border-bottom: 2px solid currentColor;
    margin-right: 0.25rem;
  }
</style>
