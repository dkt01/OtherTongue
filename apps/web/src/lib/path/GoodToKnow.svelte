<!--
  The card "Good to know" of a new learner on desktop (docs/design-standard/patterns, "The first
  run", rule 7): 3 facts, each with an icon. It shows in the side column of Learn, in the place of
  the "Today" card. The lazy code of home has it (load.ts), so the first load of the app stays
  small (scripts/check-bundle-size.mjs).
-->
<script lang="ts" module>
  export const GOOD_TO_KNOW = [
    { icon: 'path', text: 'Each lesson is open. Start where you want.' },
    { icon: 'review', text: 'Words that you answer come back for review. Your reviews show here.' },
    { icon: 'offline', text: 'The app works offline.' },
  ] as const;
</script>

<script lang="ts">
  import PathIcon from './PathIcon.svelte';
</script>

<div class="plain-card">
  <h2>Good to know</h2>
  <ul class="facts">
    {#each GOOD_TO_KNOW as fact (fact.icon)}
      <li><PathIcon name={fact.icon} />{fact.text}</li>
    {/each}
  </ul>
</div>
