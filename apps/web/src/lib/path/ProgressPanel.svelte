<!--
  The Progress tab (design/OtherTongue-6l7.32, option B, screen 5): counts only. It shows no level,
  duration, percentage, score or streak. The numbers are in progress-view.ts.
-->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import type { HomeData } from './load';
  import { doneLine, dueText, progressView, reviewLine } from './progress-view';

  let { data, due, hasNext }: { data: HomeData; due: number; hasNext: boolean } = $props();

  const view = $derived(progressView(data.course, data.progress, data.skills, data.inReview.size));
  const dueBox = $derived(dueText(due, hasNext, view.total - view.done));
</script>

<div class="progress-grid">
  <div class="progress-main">
    <p class="stat"><strong>{view.done}</strong> {doneLine(view.done, view.total)}</p>
    <p class="stat"><strong>{view.inReview}</strong> {reviewLine(view.inReview)}</p>
    <p class="due">
      <Icon name="review" />
      <span>
        <strong>{dueBox.lead}</strong>
        {dueBox.note}
      </span>
    </p>
    <h2>Answers by skill</h2>
    <ul class="plain">
      {#each view.skills as skill (skill.name)}
        <li><strong class="skill">{skill.name}</strong><span>{skill.text}</span></li>
      {/each}
    </ul>
    <p class="muted small">
      One answer can count in two rows. Typed recall also accepts English letters.
    </p>
    <p class="muted small">Speaking and tracing are practice. The app does not count them.</p>
  </div>
  <div class="progress-units">
    <h2>Lessons by unit</h2>
    <ul class="plain">
      {#each view.units as unit (unit.id)}
        <li>
          <span class="grow">Unit {unit.number}. {unit.title}</span>
          <span>{unit.done} of {unit.total} done</span>
        </li>
      {/each}
    </ul>
  </div>
</div>
