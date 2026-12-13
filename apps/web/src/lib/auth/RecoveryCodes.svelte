<!--
  The recovery codes of a new account, shown once (design/OtherTongue-uei.42, screen 9). They are
  in memory only. This page has no "Update ready" notice, because a reload would lose them.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '../player/Icon.svelte';
  import AuthLayout from './AuthLayout.svelte';
  import { codesFile, CODES_FILE, copyCodes } from './codes';

  let { codes, ondone }: { codes: readonly string[]; ondone: () => void } = $props();

  let saved = $state(false);
  let missing = $state(false);
  /** What "Copy all" did. */
  let copied = $state('');
  let file = $state('');
  let box: HTMLInputElement;

  onMount(() => {
    const url = URL.createObjectURL(new Blob([codesFile(codes)], { type: 'text/plain' }));
    file = url;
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
    box.focus();
  }
</script>

<AuthLayout title="Save your recovery codes" focusOnShow notices={false}>
  <p>
    You see these codes only now. Each code works once. If you forget your password, a code lets you
    set a new one.
  </p>
  <ol class="codes">
    {#each codes as code (code)}
      <li>{code}</li>
    {/each}
  </ol>
  <div class="codes-actions">
    <button type="button" class="button" onclick={copy}>Copy all</button>
    <a class="button" href={file} download={CODES_FILE}><Icon name="update" />Download</a>
  </div>
  <p role="status">{copied}</p>
  <form novalidate {onsubmit}>
    <label class="check">
      <input
        type="checkbox"
        bind:this={box}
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
