<!--
  The name of the account, for a password manager, on a form where the signed-in person types their
  password but no username. The person does not see it.
-->
<script lang="ts">
  import { teluguLang } from '../telugu';

  let { username }: { username: string } = $props();
</script>

{#if username}
  <input
    class="visually-hidden"
    type="text"
    name="username"
    autocomplete="username"
    value={username}
    lang={teluguLang(username)}
    readonly
    tabindex="-1"
    aria-hidden="true"
  />
{/if}
