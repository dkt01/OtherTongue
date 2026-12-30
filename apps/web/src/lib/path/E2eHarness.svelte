<!--
  The unit headers and the path of word tiles, for the end-to-end tests (e2e/word-path.spec.ts). The
  places Learn and Script have these parts (Home.svelte). The harness shows each state of them
  with test data, not course content. A press on a tile makes it the current tile, as the tile of
  the lesson beside the path is on a wide screen. No production code imports this file.
-->
<script lang="ts">
  import type { LessonProgress } from '../events/progress';
  import { buildCourse } from './course';
  import { mainNext } from './next';
  import { tileView, unitView } from './tiles';
  import UnitHeader from './UnitHeader.svelte';
  import UnitPath from './UnitPath.svelte';

  const lexeme = (
    id: string,
    script: string,
    romanization: string,
    gloss: string,
    akshara = false,
  ) => ({
    id,
    type: 'lexeme',
    script,
    romanization_iso15919: romanization,
    romanization_casual: [romanization],
    gloss_en: [gloss],
    part_of_speech: akshara ? 'akshara' : 'noun',
    verification: 'agent-checked',
  });
  const lesson = (id: string, title: string, items: string[], extra = {}) => ({
    id,
    type: 'lesson',
    title_en: title,
    strand: 'speech',
    new_items: items,
    steps: [],
    draft: false,
    ...extra,
  });

  const course = buildCourse([
    { id: 'track', type: 'track', title_en: 'Core', units: ['unit-1', 'unit-2', 'unit-3'] },
    { id: 'unit-1', type: 'unit', title_en: 'Greetings', lessons: ['hello', 'thanks'] },
    {
      id: 'unit-2',
      type: 'unit',
      title_en: 'Family and first letters',
      lessons: ['mother', 'letters', 'sister', 'long-word', 'phrase', 'review'],
    },
    { id: 'unit-3', type: 'unit', title_en: 'More letters', lessons: ['more'] },
    lesson('hello', 'Hello', ['hello-word']),
    lesson('thanks', 'Thank you', ['thanks-word']),
    lesson('mother', 'Mother', ['amma']),
    lesson('letters', 'First letters', ['a'], { strand: 'script', draft: true }),
    lesson('sister', 'Older sister', ['akka'], { draft: true }),
    lesson('long-word', 'A long word', ['long']),
    lesson('phrase', 'How are you?', ['how']),
    lesson('review', 'Review of the unit', []),
    lesson('more', 'More letters', ['aa'], { strand: 'script' }),
    lexeme('hello-word', 'నమస్కారం', 'namaskaaram', 'hello'),
    lexeme('thanks-word', 'ధన్యవాదాలు', 'dhanyavaadaalu', 'thank you'),
    lexeme('amma', 'అమ్మ', 'amma', 'mother'),
    lexeme('akka', 'అక్క', 'akka', 'older sister'),
    lexeme('long', 'నమస్కారంనమస్కారం', 'namaskaaramnamaskaaram', 'a word that is too long'),
    lexeme('how', 'మీరు ఎలా ఉన్నారు', 'meeru elaa unnaaru', 'how are you'),
    lexeme('a', 'అ', 'a', 'the letter a', true),
    lexeme('aa', 'ఆ', 'aa', 'the letter aa', true),
  ]);

  const at = (lessonId: string, status: LessonProgress['status']): LessonProgress => ({
    lessonId,
    status,
    completions: status === 'completed' ? 1 : 0,
    everCompleted: status !== 'in-progress',
    lastActivityAt: '2026-12-03T12:00:00.000Z',
  });
  // The learner did "Thank you" and then reset it: unit 1 keeps its stamp with "1 of 2 done".
  const progress: Record<string, LessonProgress> = Object.fromEntries(
    [
      at('hello', 'completed'),
      at('thanks', 'not-started'),
      at('mother', 'completed'),
      at('letters', 'completed'),
      at('phrase', 'in-progress'),
    ].map((entry) => [entry.lessonId, entry]),
  );
  const completed = new Set(['hello', 'thanks', 'mother', 'letters']);
  const nextId = mainNext(course.lessons, completed)?.id;

  let visible = $state({ romanization: true, english: true });
  let open = $state<Record<string, boolean>>({ 'unit-2': true });
  let picked = $state('');
</script>

<div class="pharness" data-testid="path-harness">
  <p>
    <button
      type="button"
      aria-pressed={visible.romanization}
      onclick={() => (visible.romanization = !visible.romanization)}
    >
      Romanization
    </button>
    <button
      type="button"
      aria-pressed={visible.english}
      onclick={() => (visible.english = !visible.english)}
    >
      English
    </button>
  </p>
  {#each course.units as unit (unit.id)}
    <UnitHeader
      unit={unitView(unit, { progress, completed })}
      open={open[unit.id] === true}
      ontoggle={() => (open[unit.id] = !open[unit.id])}
    />
    {#if open[unit.id]}
      <UnitPath
        tiles={unit.lessons.map((item) =>
          tileView(item, { progress: progress[item.id], nextId, currentId: picked, visible }),
        )}
        hrefOf={(id) => `#lesson-${id}`}
        lang="te"
        onpick={(id) => (picked = id)}
      />
    {/if}
  {/each}
  <output data-testid="picked">{picked}</output>
</div>

<style>
  .pharness {
    box-sizing: border-box;
    display: grid;
    gap: var(--c-space-3);
    min-height: 100dvh;
    /* The side padding of a page does not grow with the text. */
    padding: var(--c-space-4) min(var(--c-space-4), 16px);
    background: var(--s-color-bg);
    align-content: start;
  }

  .pharness p {
    display: flex;
    flex-wrap: wrap;
    gap: var(--c-space-2);
    margin: 0;
  }
</style>
