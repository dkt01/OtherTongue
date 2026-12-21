<!-- The units in order. A unit row opens and closes; a lesson row shows the lesson. -->
<script lang="ts">
  import type { LessonProgress } from '../events/progress';
  import Icon from '../player/Icon.svelte';
  import type { CourseLesson, Unit } from './course';
  import { plainClick } from './plain-click';
  import { homePath, type Tab } from './routes';
  import { lessonState, STATE_WORDS, strandWord } from './view';

  let {
    units,
    tab,
    progress,
    nextId,
    showingId,
    countNotDone,
    isOpen,
    ontoggle,
    onpick,
  }: {
    units: Unit[];
    tab: Tab;
    progress: Record<string, LessonProgress>;
    nextId: string | undefined;
    /** The lesson in the pane of a wide screen. */
    showingId: string | undefined;
    /** With no "Next", each unit says how many of its lessons are not done. */
    countNotDone: boolean;
    isOpen: (unit: Unit) => boolean;
    ontoggle: (unit: Unit) => void;
    onpick: (lesson: CourseLesson) => void;
  } = $props();

  const ICONS = { done: 'check', started: 'half', 'not-started': 'ring' } as const;
</script>

{#each units as unit (unit.id)}
  {@const done = unit.lessons.filter((l) => lessonState(progress[l.id]) === 'done').length}
  {@const open = isOpen(unit)}
  <h2 class="unit">
    <button
      type="button"
      class="row"
      data-focus="unit-{unit.id}"
      aria-expanded={open}
      onclick={() => ontoggle(unit)}
    >
      <span class="grow">
        Unit {unit.number}. {unit.title}
        <span class="meta">{done} of {unit.lessons.length} done</span>
        {#if countNotDone && done < unit.lessons.length}
          <span class="meta">{unit.lessons.length - done} not done</span>
        {/if}
      </span>
      <Icon name={open ? 'up' : 'down'} />
    </button>
  </h2>
  {#if open}
    <ol class="lessons">
      {#each unit.lessons as lesson (lesson.id)}
        {@const state = lessonState(progress[lesson.id])}
        <li>
          <a
            class="row"
            data-focus="row-{lesson.id}"
            href={homePath({ tab, selected: lesson.id })}
            aria-current={showingId === lesson.id ? 'true' : undefined}
            onclick={plainClick(() => onpick(lesson))}
          >
            <span class="grow">
              <span class="title">{lesson.number}. {lesson.title}</span>
              <span class="meta">
                {#if tab === 'lessons'}<span>{strandWord(lesson)}</span>{/if}
                {#if lesson.id === nextId}
                  <span class="state next"><Icon name="next" /> Next</span>
                {:else}
                  <span class="state"><Icon name={ICONS[state]} /> {STATE_WORDS[state]}</span>
                {/if}
                {#if lesson.draft}<span class="tag">Draft</span>{/if}
                {#if state === 'done' && lesson.id !== nextId}<span class="opts">
                    Redo options
                  </span>{/if}
                {#if showingId === lesson.id}<strong>Showing</strong>{/if}
              </span>
            </span>
            <Icon name="next" />
          </a>
        </li>
      {/each}
    </ol>
  {/if}
{/each}
