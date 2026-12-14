<!--
  The parts that the account forms share: one request at a time, the offline box, and
  the error summary, which takes the focus after a failed submit.
-->
<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte';
  import { plainClick } from '../path/plain-click';
  import { SIGN_IN_PATH } from '../path/routes';
  import Icon from '../player/Icon.svelte';
  import { teluguLang } from '../telugu';
  import { offlineText, type Field, type FormError, type Screen } from './messages';

  let {
    screen,
    action,
    busyText,
    submit,
    resume,
    onsignin,
    fields,
  }: {
    screen: Screen;
    /** The words of the button. */
    action: string;
    busyText: string;
    /** `null` when it worked. */
    submit: () => Promise<FormError[] | null>;
    /** A send from before the form showed. The form is busy with it, then shows its result. */
    resume?: () => Promise<FormError[] | null>;
    /** To the sign-in page, for an error with `signInAs`. */
    onsignin?: (username: string) => void;
    fields: Snippet<[(name: Field) => string | undefined]>;
  } = $props();

  let busy = $state(false);
  let errors = $state.raw<FormError[]>([]);
  let online = $state(navigator.onLine);
  let summary = $state<HTMLElement>();
  let line: HTMLElement;

  const marked = $derived(errors.flatMap((e) => (e.field ? [{ ...e, field: e.field }] : [])));
  const signInAs = $derived(errors.find((e) => e.signInAs)?.signInAs);
  const errorFor = (name: Field) => errors.find((e) => e.field === name)?.text;

  onMount(() => {
    if (resume) void run(resume);
  });

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!busy) void run(submit);
  }

  async function run(send: () => Promise<FormError[] | null>) {
    busy = true;
    errors = [];
    const found = (await send()) ?? [];
    busy = false;
    // The offline box says it already: no second copy. The box takes the focus.
    const offline = !online && found[0]?.text === offlineText(screen);
    errors = offline ? [] : found;
    await tick();
    if (offline) line.focus();
    else summary?.focus();
  }

  function focusField(event: MouseEvent, id: string) {
    event.preventDefault();
    document.getElementById(id)?.focus();
  }
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

<p
  role="status"
  tabindex="-1"
  bind:this={line}
  class:offline={!busy && !online}
  class:visually-hidden={busy}
>
  {#if busy}
    {busyText}
  {:else if !online}
    <Icon name="offline" /><span>{offlineText(screen)}</span>
  {/if}
</p>

<!-- `post`, so that a password never gets into the address, also before the script runs. -->
<form method="post" novalidate {onsubmit}>
  {#if errors.length}
    <div
      class="error-summary"
      role="group"
      aria-label="There is a problem"
      tabindex="-1"
      bind:this={summary}
    >
      <Icon name="alert" />
      <div>
        {#if marked.length}
          <strong>Check {marked.length} {marked.length === 1 ? 'field' : 'fields'}.</strong>
          {#each marked as error (error.field)}
            <a href="#{error.field}" onclick={(event) => focusField(event, error.field)}>
              {error.text}
            </a>
          {/each}
        {:else}
          {errors[0]?.text}
        {/if}
        {#if signInAs && onsignin}
          <a href={SIGN_IN_PATH} onclick={plainClick(() => onsignin(signInAs))}>
            Sign in as <span lang={teluguLang(signInAs)}>{signInAs}</span>
          </a>
        {/if}
      </div>
    </div>
  {/if}
  {@render fields(errorFor)}
  <!-- Never `disabled`: the focus stays on the button while the request runs. -->
  <button type="submit" class="button primary" aria-disabled={busy ? 'true' : undefined}>
    {busy ? busyText : action}
  </button>
</form>
