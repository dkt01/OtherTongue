<!--
  The Alpha 1 privacy note (docs/legal/alpha-1-privacy-note.md). Anyone can read it, with or
  without a session, and also with no network. It is a notice only: nothing to accept.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import note from 'virtual:privacy-note';
  import BackLink from '../auth/BackLink.svelte';
  import PageLink from '../auth/PageLink.svelte';
  import '../path/path.css';
  import Masthead from '../path/Masthead.svelte';
  import { FROM_SIGN_UP, SIGN_UP_PATH } from '../path/routes';
  import NoteText from './NoteText.svelte';

  let {
    focusOnShow,
    onnavigate,
  }: {
    /** True after the learner moved here from another page of the app. */
    focusOnShow: boolean;
    onnavigate: (path: string) => void;
  } = $props();

  // "Back" keeps the history clean, and the sign-up form still has what the learner typed.
  const fromSignUp = history.state?.[FROM_SIGN_UP] === true;
  let heading: HTMLElement;

  onMount(() => {
    document.title = `${note.title} - Other Tongue`;
    if (!focusOnShow) return;
    // The link can be far down on the page before.
    window.scrollTo(0, 0);
    heading.focus();
  });
</script>

{#snippet back()}
  <p class="back">
    {#if fromSignUp}
      <PageLink href={SIGN_UP_PATH} onnavigate={() => history.back()}>
        Back to create account
      </PageLink>
    {:else}
      <BackLink {onnavigate} />
    {/if}
  </p>
{/snippet}

<div class="path">
  <Masthead />
  <main>
    <div class="page">
      {@render back()}
      <h1 tabindex="-1" bind:this={heading}>{note.title}</h1>
      {#each note.blocks as block, i (i)}
        {#if block.type === 'heading'}
          <h2>{block.text}</h2>
        {:else if block.type === 'paragraph'}
          <p><NoteText content={block.content} /></p>
        {:else}
          <ul>
            {#each block.items as item, j (j)}
              <li>
                <NoteText content={item.content} />
                {#if item.items.length}
                  <ul>
                    {#each item.items as content, k (k)}
                      <li><NoteText {content} /></li>
                    {/each}
                  </ul>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      {/each}
      {@render back()}
    </div>
  </main>
</div>

<style>
  ul {
    margin: 0.5rem 0;
    padding-inline-start: 1.25rem;
  }
  li {
    margin: 0.25rem 0;
  }
  /* A link that is alone on its line starts at the edge of the text. */
  .back > :global(.button.link) {
    padding-inline: 0;
  }
</style>
