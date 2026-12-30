<!--
  The page of one lesson with its redo actions: LessonCard.svelte, and RedoOptions.svelte for a
  done lesson. Home.svelte loads this file on demand. A visit to the path needs no such page, so it
  is not in the first chunk (scripts/check-bundle-size.mjs).
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getEventLog } from '../events/log';
  import type { LessonProgress } from '../events/progress';
  import type { CourseLesson } from './course';
  import LessonCard from './LessonCard.svelte';
  import { lessonStatus } from './lesson-status';
  import { canRedo, resetDoneText, resetLesson } from './redo';
  import RedoOptions from './RedoOptions.svelte';
  import type { Visible } from './visible';

  let {
    lesson,
    progress,
    lead,
    level,
    showStatus,
    openLabel,
    visible,
    onopen,
    afterTitle,
    onreset,
  }: {
    lesson: CourseLesson;
    progress: LessonProgress | undefined;
    /** The small line above the title. */
    lead: string;
    /** 1 on the lesson page of a phone, where the lesson title is the page heading. */
    level: 1 | 2;
    /** The page has the state line. The page of the next lesson has none. */
    showStatus: boolean;
    openLabel: string;
    visible: Visible;
    onopen: (id: string) => void;
    afterTitle?: Snippet;
    /** Called after a saved reset, with the text for the status region of the page. */
    onreset: (note: string) => void;
  } = $props();
</script>

{#snippet redo()}
  <RedoOptions
    {lesson}
    {onopen}
    onreset={(l) => resetLesson(getEventLog(), l.id)}
    ondone={(l) => onreset(resetDoneText(l.title))}
  />
{/snippet}

<LessonCard
  {lesson}
  {lead}
  {level}
  status={showStatus ? lessonStatus(progress) : undefined}
  {openLabel}
  {visible}
  {onopen}
  {afterTitle}
  redo={canRedo(progress) ? redo : undefined}
/>
