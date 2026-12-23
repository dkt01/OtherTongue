<!-- One lesson: where it is, its title, its draft banner, its words and the button that opens it. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import type { CourseLesson } from './course';
  import { plainClick } from './plain-click';
  import { lessonPath } from './routes';
  import type { Visible } from './visible';
  import WordList from './WordList.svelte';

  let {
    lesson,
    lead,
    isNext = false,
    level = 2,
    status,
    openLabel,
    visible,
    onopen,
    afterTitle,
    redo,
  }: {
    lesson: CourseLesson;
    /** The small line above the title. */
    lead: string;
    /** The next lesson has a larger title. */
    isNext?: boolean;
    /** 1 on the lesson page of a phone, where the lesson title is the page heading. */
    level?: 1 | 2;
    status?: string;
    openLabel: string;
    visible: Visible;
    onopen: (id: string) => void;
    afterTitle?: Snippet;
    /** On a done lesson, the redo actions take the place of the open button. */
    redo?: Snippet;
  } = $props();
</script>

<p class="kicker">{lead}</p>
<svelte:element
  this={level === 1 ? 'h1' : 'h2'}
  class={['lesson-title', { next: isNext }]}
  tabindex="-1"
  data-focus="lesson-heading"
>
  {lesson.title}
</svelte:element>
{@render afterTitle?.()}
{#if lesson.draft}
  <p class="banner">
    <Icon name="info" />
    <span>Draft lesson, not yet checked by a native speaker</span>
  </p>
{/if}
{#if status}<p>{status}</p>{/if}
<WordList words={lesson.words} {visible} />
{#if redo}
  {@render redo()}
{:else}
  <a
    class="button primary"
    data-focus="open"
    href={lessonPath(lesson.id)}
    onclick={plainClick(() => onopen(lesson.id))}
  >
    {openLabel}
  </a>
{/if}
