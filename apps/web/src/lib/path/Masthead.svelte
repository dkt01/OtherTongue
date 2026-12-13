<!--
  The masthead of every page with navigation (design/OtherTongue-uei.42, option C). The design
  also puts dictionary search and the sync state here. Each one comes with the bead that builds
  it: the app shows no control for a feature that it does not have.
-->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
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
      data-focus="settings"
      href={SETTINGS_PATH}
      aria-current={current ? 'page' : undefined}
      onclick={plainClick(onsettings)}
    >
      <Icon name="user" />Settings
    </a>
  {/if}
</header>
