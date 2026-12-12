<!--
  The parts that the sign-in and sign-up forms share: one request at a time, the offline line, and
  the error summary, which takes the focus after a failed submit.
-->
<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import { offlineText, type FormError, type Screen } from './messages';

  let {
    screen,
    action,
    busyText,
    submit,
    fields,
  }: {
    screen: Screen;
    /** The words of the button. */
    action: string;
    busyText: string;
    /** `null` when it worked. */
    submit: () => Promise<FormError | null>;
    fields: Snippet<[FormError | null]>;
  } = $props();

  let busy = $state(false);
  let failure = $state.raw<FormError | null>(null);
  let online = $state(navigator.onLine);
  let summary = $state<HTMLElement>();

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    failure = null;
    failure = await submit();
    busy = false;
    await tick();
    summary?.focus();
  }

  function focusField(event: MouseEvent, id: string) {
    event.preventDefault();
    document.getElementById(id)?.focus();
  }
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

<p role="status">{busy ? busyText : online ? '' : offlineText(screen)}</p>

<!-- `post`, so that a password never gets into the address, also before the script runs. -->
<form method="post" novalidate {onsubmit}>
  {#if failure}
    <div class="error-summary" tabindex="-1" bind:this={summary}>
      <Icon name="alert" />
      <span>
        {#if failure.field}
          <strong>Check 1 field.</strong>
          <a href="#{failure.field}" onclick={(event) => focusField(event, failure!.field!)}>
            {failure.text}
          </a>
        {:else}
          {failure.text}
        {/if}
      </span>
    </div>
  {/if}
  {@render fields(failure)}
  <!-- Never `disabled`: the focus stays on the button while the request runs. -->
  <button type="submit" class="button primary" aria-disabled={busy ? 'true' : undefined}>
    {action}
  </button>
</form>
