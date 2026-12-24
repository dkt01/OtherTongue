<!--
  The progress on the page "You" (design/OtherTongue-6l7.32, option B, screen 5): counts only. It
  shows no level, duration, percentage, score or streak. The numbers are in progress-view.ts.
-->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import type { HomeData } from './load';
  import { doneLine, progressView, reviewLine } from './progress-view';
  import { dueText } from './view';

  /** `due` is null until the count has loaded, and when it cannot load. */
  let { data, due, hasNext }: { data: HomeData; due: number | null; hasNext: boolean } = $props();

  const view = $derived(progressView(data.course, data.progress, data.skills, data.inReview.size));
  const dueBox = $derived(due === null ? null : dueText(due, hasNext, view.total - view.done));
</script>

<div class="progress-grid">
  <div class="progress-main">
    <p class="stat"><strong>{view.done}</strong> {doneLine(view.done, view.total)}</p>
    <p class="stat"><strong>{view.inReview}</strong> {reviewLine(view.inReview)}</p>
    {#if dueBox}
      <p class="due">
        <Icon name="review" />
        <span>
          <strong>{dueBox.lead}</strong>
          {dueBox.note}
        </span>
      </p>
    {/if}
    <h3>Answers by skill</h3>
    <ul class="plain" role="list">
      {#each view.skills as skill (skill.name)}
        <li><strong class="skill">{skill.name}</strong><span>{skill.text}</span></li>
      {/each}
    </ul>
    <p class="muted small">
      One answer can count in two rows. Typed recall accepts answers in English letters.
    </p>
    <p class="muted small">Speaking and tracing are practice. The app does not count them.</p>
  </div>
  <div class="progress-units">
    <h3>Lessons by unit</h3>
    <ul class="plain" role="list">
      {#each view.units as unit (unit.id)}
        <li>
          <span class="grow">Unit {unit.number}. {unit.title}</span>
          <span>{unit.done} of {unit.total} done</span>
        </li>
      {/each}
    </ul>
  </div>
</div>
