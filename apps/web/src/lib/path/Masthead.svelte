<!--
  The masthead of every page with navigation (design/OtherTongue-uei.42, option C). The Settings
  link also says the sync state. The dictionary search link looks like a field
  (design/OtherTongue-6l7.34, option A). A page with a search field does not have it.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import { syncView } from '../sync/view';
  import { plainClick } from './plain-click';
  import { DICTIONARY_PATH, HELP_PATH, SETTINGS_PATH } from './routes';

  let {
    onsettings,
    onsearch,
    onhelp,
    helpCurrent = false,
    current = false,
  }: {
    /**
     * If `onhelp` is not set, there is no Help link (design/OtherTongue-6l7.36, decision 6). On the
     * Help page, it focuses the heading.
     */
    onhelp?: () => void;
    /** True on the Help page. */
    helpCurrent?: boolean;
    /** With none, there is no Settings link: nobody is signed in. */
    onsettings?: () => void;
    /** True on the Settings page. */
    current?: boolean;
    /**
     * With none, there is no search link. It must put the search field on the page and focus it
     * before it returns (docs/specs/dictionary.md section 11.3, rule 7).
     */
    onsearch?: () => void;
  } = $props();

  const media = window.matchMedia('(min-width: 48rem)');
  let wide = $state(media.matches);
  let header: HTMLElement;
  onMount(() => {
    // The search link moves on the page, so the focused one is a new element: focus it again. A
    // wide entry page has no link: then the title of the page takes the focus.
    const relayout = () => {
      const active = document.activeElement as HTMLElement | null;
      const held = header.contains(active) && active?.dataset.focus === 'search-link';
      wide = media.matches;
      if (!held) return;
      setTimeout(() => {
        const link = header.querySelector<HTMLElement>('[data-focus="search-link"]');
        (link ?? document.querySelector<HTMLElement>('main h1'))?.focus();
      });
    };
    media.addEventListener('change', relayout);
    return () => media.removeEventListener('change', relayout);
  });

  const sync = $derived(syncView());
  /** The visible words stay together at the start; the words for the "!" mark come last. */
  const label = $derived(
    sync ? `Settings, ${sync.short}${sync.newNotice ? ', 1 new notice' : ''}` : undefined,
  );
</script>

<!-- The DOM order is the order on the screen: on a phone, the link has a line under the others. -->
{#snippet search()}
  {#if onsearch}
    <a
      class="button search"
      data-focus="search-link"
      href={DICTIONARY_PATH}
      onclick={plainClick(onsearch)}
    >
      <Icon name="search" />
      Search the dictionary
    </a>
  {/if}
{/snippet}

<header class="masthead" bind:this={header}>
  <span class="brand">
    <svg class="logo" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 5h16v11h-8l-5 4v-4H4z" />
    </svg>
    Other Tongue
  </span>
  {#if wide}{@render search()}{/if}
  {#if onhelp}
    <a
      class="button help"
      data-focus="help"
      href={HELP_PATH}
      aria-current={helpCurrent ? 'page' : undefined}
      onclick={plainClick(() => onhelp?.())}
    >
      <Icon name="help" />
      Help
    </a>
  {/if}
  {#if onsettings}
    <a
      class="button account"
      class:warn={sync?.warn}
      data-focus="settings"
      href={SETTINGS_PATH}
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      onclick={plainClick(onsettings)}
    >
      <Icon name="user" />
      <span class="account-text">
        <strong>
          Settings{#if sync?.newNotice}<span class="newmark" aria-hidden="true"></span>{/if}
        </strong>
        {#if sync}
          <span class="acc-sync"><Icon name={sync.icon} />{sync.short}</span>
        {/if}
      </span>
    </a>
  {/if}
  {#if !wide}{@render search()}{/if}
</header>
