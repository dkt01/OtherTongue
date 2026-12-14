<!--
  The masthead of every page with navigation (design/OtherTongue-uei.42, option C). The Settings
  link also says the sync state. The design puts dictionary search here too. It comes with the
  bead that builds it: the app shows no control for a feature that it does not have.
-->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import { syncView } from '../sync/view';
  import { plainClick } from './plain-click';
  import { SETTINGS_PATH } from './routes';

  let {
    onsettings,
    current = false,
  }: {
    /** With none, there is no Settings link: nobody is signed in. */
    onsettings?: () => void;
    /** True on the Settings page. */
    current?: boolean;
  } = $props();

  const sync = $derived(syncView());
  /** The visible words stay together at the start; the words for the "!" mark come last. */
  const label = $derived(
    sync ? `Settings, ${sync.short}${sync.newNotice ? ', 1 new notice' : ''}` : undefined,
  );
</script>

<header class="masthead">
  <span class="brand">
    <svg class="logo" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 5h16v11h-8l-5 4v-4H4z" />
    </svg>
    Other Tongue
  </span>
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
</header>
