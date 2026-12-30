<!--
  The list of culture notes (docs/specs/festivals.md section 8, rules 1 to 3 and 9;
  docs/design-standard/components/content.md, "List of culture notes"). Each row is one link. Its
  name has the name in the script, the romanization and the English name.
-->
<script lang="ts">
  import Views from '../dictionary/Views.svelte';
  import { notePath } from '../dictionary/view';
  import { LANGUAGE } from '../packs/id';
  import { plainClick } from '../path/plain-click';
  import { DICTIONARY_PATH } from '../path/routes';
  import Icon from '../player/Icon.svelte';
  import { LIST_INTRO, type ListRow } from './view';

  let {
    rows,
    onopen,
    onwords,
  }: {
    rows: ListRow[];
    onopen: (festivalId: string) => void;
    /** The view "Words". */
    onwords: () => void;
  } = $props();
</script>

<h1 tabindex="-1">Dictionary</h1>
{#if rows.length > 0}
  <Views culture onopen={onwords} />
  <p class="muted">{LIST_INTRO}</p>
  <ul class="results">
    {#each rows as row (row.id)}
      <li>
        <a
          class="result"
          data-focus="note-{row.id}"
          href={notePath(row.id)}
          onclick={plainClick(() => onopen(row.id))}
        >
          <span class="grow">
            {#if row.script}
              <span class="mid" lang={LANGUAGE}>{row.script}</span>
            {/if}
            <span class="line">
              {#if row.romanization}
                <span class="roman" lang="{LANGUAGE}-Latn">{row.romanization}</span>
              {/if}
              <span class="muted">{row.nameEn}. {row.summary}</span>
            </span>
            <span class="matched when">
              {#if row.tag}
                <span class="tag today">
                  <!-- The icon "spark" of the design standard. The word beside it says the same. -->
                  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z" />
                  </svg>
                  {row.tag}
                </span>
              {/if}
              <span>{row.when}</span>
              {#if row.unverified}
                <span class="tag"><Icon name="alert" /> Unverified</span>
              {/if}
            </span>
          </span>
          <Icon name="next" />
        </a>
      </li>
    {/each}
  </ul>
{:else}
  <!-- A pack with no festival has no view "Culture notes" (rule 9), so no control shows here. -->
  <p>The dictionary has no culture notes yet.</p>
  <p>
    <a class="button" href={DICTIONARY_PATH} onclick={plainClick(onwords)}>Back to search</a>
  </p>
{/if}
