<!--
  "Report a problem" at the end of a signed-in screen (design/OtherTongue-6l7.38, option B). The
  form that it opens belongs to its owner (form.svelte.ts), not to the button. The styles are the
  same as in ReportEntry.svelte (report/styles.test.ts).
-->
<script lang="ts">
  import type { ReportForm } from './form.svelte';
  import type { Place } from './report';

  let { form, place }: { form: ReportForm; place: () => Place } = $props();
</script>

<!-- Only for a signed-in learner (spec section 5). -->
{#if form.signedIn}
  <div class="report-entry">
    <button {@attach form.attach} type="button" onclick={() => void form.open(place)}>
      Report a problem
    </button>
    <!-- Not there before it has words: the screen has its own alerts. -->
    {#if form.failed}<p role="alert">We could not open the form. Try again.</p>{/if}
  </div>
{/if}

<style>
  .report-entry {
    text-align: center;
    padding: 1rem 1rem 0.75rem;
  }
  /* The report button (docs/design-standard/components/actions.md, "Button", variant "Report"). */
  button {
    font: inherit;
    font-size: var(--c-type-size-meta);
    font-weight: var(--c-type-weight-emphasis);
    color: var(--s-color-text);
    background: none;
    min-width: var(--c-size-target);
    min-height: var(--c-size-target);
    padding: var(--c-space-1) 0.875rem;
    border: var(--c-shape-line-thin) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-control);
    cursor: pointer;
  }
  @media (hover: hover) {
    button:hover {
      border-color: var(--s-color-text);
    }
  }
  p {
    margin: 0;
    color: var(--c-color-wrong-text);
  }
</style>
