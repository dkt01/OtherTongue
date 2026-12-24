<!--
  The list of gains of the lesson end (docs/design-standard/components/learning.md, "List of
  gains"). `gainLines` leaves out a line with a count of 0, and with no line there is no list.
-->
<script lang="ts">
  import type { GainLine } from './gains';

  let { lines }: { lines: GainLine[] } = $props();
</script>

{#if lines.length > 0}
  <!-- The role: a list with no markers is not a list in Safari. -->
  <ul class="gains" role="list">
    {#each lines as line (line.id)}
      <li class="gain">
        <!-- The icon "spark" of the design standard. The words beside it carry the meaning. -->
        <svg class="spark" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z" />
        </svg>
        <span><strong>{line.count}</strong> {line.text}</span>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .gains {
    display: grid;
    gap: var(--c-space-2);
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
    text-align: left;
  }

  .gain {
    display: flex;
    align-items: center;
    gap: var(--c-space-3);
    padding: var(--c-space-2) var(--c-space-3);
    border: var(--c-shape-line) solid var(--s-color-line-soft);
    border-radius: var(--c-shape-radius-small);
    background: var(--s-color-card);
    font-weight: var(--c-type-weight-strong);
    overflow-wrap: anywhere;
  }

  .gain strong {
    font-weight: var(--c-type-weight-title);
  }

  .spark {
    flex: none;
    width: var(--c-icon-size-large);
    height: var(--c-icon-size-large);
    fill: none;
    stroke: var(--s-color-accent-text);
    stroke-width: var(--c-icon-line);
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
  }

  /*
   * A line rises after a delay of 13 gaps, while the pieces of the drawing still move out
   * (motion.md, named motion 10). The list has 1 line now. When it gets more lines, give each
   * line a later delay.
   */
  @media (prefers-reduced-motion: no-preference) {
    .gain {
      animation: rise var(--c-motion-step) var(--c-ease-enter) calc(var(--c-motion-end-gap) * 13)
        both;
    }
  }

  @media (forced-colors: active) {
    .spark {
      stroke: CanvasText;
    }
  }
</style>
