<!--
  The recovery codes of a new account or of a new set, shown once (design/OtherTongue-uei.42,
  screen 9). They are in memory only. This page has no update notice, because a reload would lose
  them. Until the learner says that they saved the codes, the browser asks before it leaves the
  page.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import { askBeforeLeave, codesFile, CODES_FILE, copyCodes } from './codes';

  let {
    codes,
    renewed = false,
    ondone,
  }: {
    codes: readonly string[];
    /** True for a new set, which replaced the old codes. */
    renewed?: boolean;
    ondone: () => void;
  } = $props();

  let saved = $state(false);
  let missing = $state(false);
  /** What "Copy all" did. */
  let copied = $state('');
  let downloadUrl = $state('');
  let savedBox: HTMLInputElement;

  onMount(() => {
    const url = URL.createObjectURL(new Blob([codesFile(codes)], { type: 'text/plain' }));
    downloadUrl = url;
    return () => URL.revokeObjectURL(url);
  });

  async function copy() {
    copied = '';
    copied = (await copyCodes(codes))
      ? 'Copied all codes.'
      : 'We could not copy the codes. Use "Download", or select them and copy them.';
  }

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (saved) return ondone();
    missing = true;
    savedBox.focus();
  }

  function onbeforeunload(event: BeforeUnloadEvent) {
    if (!saved) askBeforeLeave(event);
  }
</script>

<svelte:window {onbeforeunload} />

<AuthLayout title="Save your recovery codes" focusOnShow notices="none">
  {#if renewed}
    <p>These are your new codes. Your old codes do not work any more.</p>
  {/if}
  <p>
    We cannot show these codes again. Each code works once. If you forget your password, a code lets
    you set a new one.
  </p>
  <ol class="codes">
    {#each codes as code (code)}
      <li>{code}</li>
    {/each}
  </ol>
  <div class="codes-actions">
    <button type="button" class="button" onclick={copy}>Copy all</button>
    <a class="button" href={downloadUrl} download={CODES_FILE}><Icon name="download" />Download</a>
  </div>
  <p role="status">{copied}</p>
  <form novalidate {onsubmit}>
    <label class="check">
      <input
        type="checkbox"
        required
        bind:this={savedBox}
        bind:checked={saved}
        aria-invalid={missing && !saved ? 'true' : undefined}
        aria-describedby="saved-error"
      />
      I saved these codes
    </label>
    <div class="field" id="saved-error" role="alert">
      {#if missing && !saved}
        <span class="error">
          <Icon name="alert" />Save the codes, then check "I saved these codes".
        </span>
      {/if}
    </div>
    <button type="submit" class="button primary">Continue</button>
  </form>
</AuthLayout>
