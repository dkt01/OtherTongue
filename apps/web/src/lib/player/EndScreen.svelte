<!-- Lesson end: the counts and the words of the lesson. v1 has no pass mark. -->
<script lang="ts">
  import DraftBanner from './DraftBanner.svelte';
  import Icon from './Icon.svelte';
  import type { ItemView } from './items';

  let {
    draft,
    summary,
    words,
    onpath,
    onagain,
  }: {
    draft: boolean;
    summary: string;
    words: ItemView[];
    onpath: () => void;
    onagain: () => void;
  } = $props();
</script>

{#if draft}<DraftBanner />{/if}
<div class="panes">
  <div class="stim">
    <h1 tabindex="-1"><Icon name="check" /> Lesson complete</h1>
    <p>{summary}</p>
    <div class="actions">
      <button type="button" class="btn primary" onclick={onpath}>Back to the path</button>
      <button type="button" class="btn link" onclick={onagain}>Do the lesson again</button>
    </div>
  </div>
  <div class="resp">
    {#if words.length > 0}
      <table>
        <caption>Words in this lesson</caption>
        <thead>
          <tr>
            <th scope="col">Word</th><th scope="col">Romanization</th><th scope="col">Meaning</th>
          </tr>
        </thead>
        <tbody>
          {#each words as word (word.ref)}
            <tr>
              <td lang="te">{word.script}</td>
              <td lang="te-Latn">{word.romanization}</td>
              <td>{word.meaning}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</div>
