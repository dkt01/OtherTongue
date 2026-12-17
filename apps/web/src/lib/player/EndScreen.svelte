<!-- Lesson end: the counts and the words of the lesson. v1 has no pass mark. -->
<script lang="ts">
  import InstallSteps from '../pwa/InstallSteps.svelte';
  import DraftBanner from './DraftBanner.svelte';
  import Icon from './Icon.svelte';
  import type { ItemView } from './items';

  let {
    draft,
    summary,
    words,
    install = false,
    onpath,
    onagain,
  }: {
    draft: boolean;
    summary: string;
    words: ItemView[];
    /** The install box shows. The player decided before this screen rendered. */
    install?: boolean;
    onpath: () => void;
    onagain: () => void;
  } = $props();

  let boxOpen = $state(true);
  let heading: HTMLElement;
  /** The box goes away: the page heading takes the focus. */
  function closeBox() {
    boxOpen = false;
    heading.focus();
  }
</script>

{#if draft}<DraftBanner />{/if}
<div class="panes">
  <div class="stim">
    <h1 tabindex="-1" bind:this={heading}><Icon name="check" /> Lesson complete</h1>
    <p>{summary}</p>
    {#if install && boxOpen}
      <section class="install-box" aria-labelledby="install-title">
        <h2 id="install-title">Install Other Tongue</h2>
        <InstallSteps
          where="end"
          headingId="install-title"
          onnotnow={closeBox}
          onbrowserdone={closeBox}
        />
      </section>
    {/if}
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

<style>
  .install-box {
    border: 2px solid var(--line);
    border-radius: var(--radius);
    padding: 0.5rem 0.75rem;
    margin: 0.75rem 0;
  }
  .install-box h2 {
    margin: 0.25rem 0;
    font-size: 1.125rem;
  }
</style>
