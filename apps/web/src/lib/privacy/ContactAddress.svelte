<!--
  The value of `[contact address]`. The fallback words show only after the request failed or the
  server gave no address, never while the app waits.
-->
<script lang="ts">
  import { loadContactEmail, mailtoHref, NO_CONTACT_ADDRESS } from './contact';

  const address = loadContactEmail();
</script>

{#await address}Loading…{:then email}{#if email}<a href={mailtoHref(email)}>
      {email}
    </a>{:else}{NO_CONTACT_ADDRESS}{/if}{/await}

<style>
  a {
    color: var(--s-color-accent-text);
  }
</style>
