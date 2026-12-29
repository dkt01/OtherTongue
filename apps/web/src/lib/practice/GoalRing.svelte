<!--
  The ring of the daily goal (docs/design-standard/components/learning.md, "Goal chip"): a track,
  and a fill with round ends that starts at the top and goes clockwise. Its line is 10% of its
  size. The goal chip and the goal row of the "Today" card show it. It is a decoration: the words
  beside it carry the count. It has no motion.
-->
<script lang="ts">
  import { RING_RADIUS, ringDash } from './bar-text';

  let {
    answers,
    of,
    card = false,
  }: {
    answers: number;
    of: number;
    /** `card`: 3.25 rem, for the "Today" card. If not, `--c-icon-size-large`, for the chip. */
    card?: boolean;
  } = $props();
</script>

<svg class="ring" class:card viewBox="0 0 40 40" aria-hidden="true">
  <circle class="track" cx="20" cy="20" r={RING_RADIUS} />
  <!-- The fill starts at the top and goes clockwise. -->
  <circle
    class="fill"
    cx="20"
    cy="20"
    r={RING_RADIUS}
    stroke-dasharray={ringDash(answers, of)}
    transform="rotate(-90 20 20)"
  />
</svg>

<style>
  .ring {
    flex: none;
    width: var(--c-icon-size-large);
    height: var(--c-icon-size-large);
    fill: none;
    stroke-width: 4;
  }

  .card {
    width: 3.25rem;
    height: 3.25rem;
  }

  .track {
    stroke: var(--s-color-track);
  }

  .fill {
    stroke: var(--s-color-accent);
    stroke-linecap: round;
  }

  @media (forced-colors: active) {
    .track {
      stroke: GrayText;
    }

    .fill {
      stroke: Highlight;
    }
  }
</style>
