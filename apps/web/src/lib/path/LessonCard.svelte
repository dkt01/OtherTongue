<!--
  The page of one lesson of the path: where it is, its title, its draft banner, its state, its
  words and the button that opens it. A done lesson has the redo actions in place of the button.
  On a phone it is a page. On desktop it shows beside the path.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { CourseLesson } from './course';
  import PathIcon from './PathIcon.svelte';
  import { plainClick } from './plain-click';
  import { lessonPath } from './routes';
  import { DRAFT_LESSON } from './view';
  import type { Visible } from './visible';
  import WordList from './WordList.svelte';

  let {
    lesson,
    lead,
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

<div class="lesson-card">
  <p class="kicker">{lead}</p>
  <svelte:element
    this={level === 1 ? 'h1' : 'h2'}
    class="lesson-title"
    tabindex="-1"
    data-focus="lesson-heading"
  >
    {lesson.title}
  </svelte:element>
  {@render afterTitle?.()}
  {#if lesson.draft}
    <p class="banner"><PathIcon name="alert" /><span>{DRAFT_LESSON}</span></p>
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
</div>
