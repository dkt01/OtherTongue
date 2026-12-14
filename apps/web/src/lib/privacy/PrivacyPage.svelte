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
  import UpdateNeededNotice from '../pwa/UpdateNeededNotice.svelte';
  import UpdateNotice from '../pwa/UpdateNotice.svelte';
  import { updateNeeded } from '../pwa/update-needed.svelte';
  import NoteText from './NoteText.svelte';
  import type { Inline } from './parse';

  let {
    focusOnShow,
    onnavigate,
  }: {
    /** True after the learner moved here from another page of the app. */
    focusOnShow: boolean;
    onnavigate: (path: string) => void;
  } = $props();

  // Sign-up is one entry back: "Back" goes there in the history, so that it adds no new entry.
  // What the person typed is in memory, and a "Reload" would lose it.
  const fromSignUp = history.state?.[FROM_SIGN_UP] === true;
  let heading: HTMLElement;
  const isContact = (part: Inline) => typeof part !== 'string' && 'contact' in part;

  onMount(() => {
    document.title = `${note.title} - Other Tongue`;
    if (!focusOnShow) return;
    // The page before can be scrolled down, and a new page starts at its top.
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
  {#if updateNeeded.active}
    <UpdateNeededNotice />
  {:else if !fromSignUp}
    <UpdateNotice onlater={() => heading.focus()} />
  {/if}
  <main>
    <div class="page">
      {@render back()}
      <h1 tabindex="-1" bind:this={heading}>{note.title}</h1>
      {#each note.blocks as block, i (i)}
        {#if block.type === 'heading'}
          <h2>{block.text}</h2>
        {:else if block.type === 'paragraph'}
          <!-- The address arrives after the page: a screen reader then reads the whole line. -->
          <p role={block.content.some(isContact) ? 'status' : undefined}>
            <NoteText content={block.content} />
          </p>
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
