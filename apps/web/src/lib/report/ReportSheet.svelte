<!--
  The report form: a sheet at the bottom of a phone, a side panel on a wide screen
  (design/OtherTongue-6l7.38, option B; docs/specs/problem-report.md section 5). A native modal
  dialog keeps the focus in it and closes on Escape.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import { PRIVACY_PATH } from '../path/routes';
  import { createDraft } from './draft.svelte';
  import {
    appBuild,
    CATEGORIES,
    categoryName,
    fieldLang,
    ISSUE_LIST_URL,
    issueUrl,
    keyboardInset,
    languageRuns,
    MAX_TEXT,
    messageText,
    SCREEN_NAMES,
    SECURITY_URL,
    textLength,
    type Place,
  } from './report';
  import { openSignIn } from './sign-in';

  let { place, onclose }: { place: Place; onclose: () => void } = $props();

  const auth = getAuth();
  const at = untrack(() => place);
  const draft = createDraft(at);
  let online = $state(navigator.onLine);
  let inset = $state(0);
  let dialog: HTMLDialogElement;
  let heading: HTMLElement;
  let message = $state<HTMLElement>();
  let sentTitle = $state<HTMLElement>();
  let textField = $state<HTMLTextAreaElement>();
  let fieldsetElement = $state<HTMLElement>();
  let gone = false;

  const outcome = $derived(draft.outcome);
  const count = $derived(textLength(draft.text));
  const expired = $derived(outcome?.kind === 'expired');
  const finished = $derived(outcome?.kind === 'unknown' || expired);
  /** The server refused the words of the message. */
  const badText = $derived(outcome?.kind === 'private' || outcome?.kind === 'invalid');
  const unavailable = $derived(!online || draft.sending || draft.waiting);
  const label = $derived(
    draft.sending ? 'Sending…' : draft.checking ? 'Check or send report' : 'Send public report',
  );

  onMount(() => {
    dialog.showModal();
    heading.focus();
    const view = window.visualViewport;
    const fit = () => {
      inset = view ? keyboardInset(window.innerHeight, view) : 0;
      // The field that the learner types in stays above the keyboard.
      if (inset && dialog.contains(document.activeElement))
        void tick().then(() => document.activeElement?.scrollIntoView({ block: 'nearest' }));
    };
    view?.addEventListener('resize', fit);
    view?.addEventListener('scroll', fit);
    return () => {
      gone = true;
      draft.close();
      view?.removeEventListener('resize', fit);
      view?.removeEventListener('scroll', fit);
    };
  });

  /** The result is at the top and the learner is at Send, so the focus moves to it. */
  async function submit() {
    if (unavailable) return;
    const sent = await draft.submit();
    await tick();
    if (gone) return;
    if (sent) (sentTitle ?? message)?.focus();
    else if (draft.missing.category)
      fieldsetElement?.querySelector<HTMLInputElement>('input')?.focus();
    else if (draft.missing.text) textField?.focus();
  }

  async function signIn() {
    if (!online) return;
    // The server says that the session ended. Only then does the sign-in page stay.
    await auth.refresh();
    if (gone || !auth.expired) return;
    onclose();
    openSignIn();
  }
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

{#snippet runs(text: string)}
  {#each languageRuns(text) as run, i (i)}<span lang={run.lang}>{run.text}</span>{/each}
{/snippet}

{#snippet where()}
  {#if at.screen === 'lesson' && at.lessonId}
    {@render runs(at.lessonTitle ?? '')} ({at.lessonId})
  {:else}
    {SCREEN_NAMES[at.screen]}
  {/if}
{/snippet}

<dialog
  bind:this={dialog}
  class="sheet"
  style:--keyboard="{inset}px"
  aria-labelledby="report-title"
  {onclose}
>
  <div class="bar">
    <h2 id="report-title" tabindex="-1" bind:this={heading}>Report a problem</h2>
    <button type="button" class="plain" onclick={() => dialog.close()}>Close</button>
  </div>
  <div class="body">
    <div role="status">
      {#if !online && outcome?.kind !== 'sent'}
        <div class="box" id="report-offline">
          <strong>Connect to the internet to send this report.</strong>
          <p>Keep this form open. The app does not save or queue your report.</p>
        </div>
      {/if}
    </div>

    {#if outcome?.kind === 'sent'}
      <div class="box ok">
        <h3 tabindex="-1" bind:this={sentTitle}>Report sent</h3>
        <p>
          Thank you.
          <a href={issueUrl(outcome.issue)} target="_blank" rel="noopener noreferrer">
            See your public report (issue {outcome.issue}), opens in a new tab
          </a>
        </p>
      </div>
      <button type="button" class="plain primary" onclick={() => dialog.close()}>
        {at.screen === 'lesson' ? 'Back to the lesson' : 'Close'}
      </button>
    {:else}
      {#if outcome}
        <div class="box bad" id="report-message" tabindex="-1" bind:this={message}>
          <p>{messageText(outcome)}</p>
          {#if outcome.kind === 'limited' && !draft.waiting}
            <p>You can try again now.</p>
          {/if}
          {#if outcome.kind === 'unknown'}
            <p>
              <a href={ISSUE_LIST_URL} target="_blank" rel="noopener noreferrer">
                See the public issue list, opens in a new tab
              </a>
            </p>
          {/if}
        </div>
      {/if}

      {#if expired}
        <button
          type="button"
          class="plain primary"
          aria-disabled={!online ? 'true' : undefined}
          aria-describedby={!online ? 'report-offline' : undefined}
          onclick={() => void signIn()}
        >
          Sign in
        </button>
      {:else}
        <form
          novalidate
          onsubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <p class="muted">You were on: {@render where()}</p>
          <fieldset
            bind:this={fieldsetElement}
            disabled={draft.locked}
            aria-describedby={draft.missing.category ? 'report-category-error' : undefined}
          >
            <legend>What kind of problem?</legend>
            {#each CATEGORIES as [key, name] (key)}
              <label class="option" class:chosen={draft.category === key}>
                <input
                  type="radio"
                  name="category"
                  value={key}
                  checked={draft.category === key}
                  onchange={() => (draft.category = key)}
                />
                {name}
              </label>
            {/each}
          </fieldset>
          {#if draft.missing.category}
            <p class="error" id="report-category-error">Choose what kind of problem it is.</p>
          {/if}

          <label class="title" for="report-text">What happened?</label>
          <textarea
            id="report-text"
            rows="5"
            bind:this={textField}
            value={draft.text}
            readonly={draft.locked}
            lang={fieldLang(draft.text)}
            aria-invalid={draft.missing.text || badText ? 'true' : undefined}
            aria-describedby="{draft.missing.text ? 'report-text-error ' : ''}{badText
              ? 'report-message '
              : ''}report-count"
            oninput={(event) => (draft.text = event.currentTarget.value)}></textarea>
          {#if draft.missing.text}
            <p class="error" id="report-text-error">Write a message of 1 to 2,000 characters.</p>
          {/if}
          <p class="muted" class:error={count > MAX_TEXT} id="report-count">
            {count.toLocaleString('en')} of {MAX_TEXT.toLocaleString('en')} characters
          </p>

          <div class="box">
            <strong>Sent with your message</strong>
            <dl>
              <dt>Category</dt>
              <dd>{draft.category ? categoryName(draft.category) : 'Not chosen'}</dd>
              <dt>{at.screen === 'lesson' && at.lessonId ? 'Lesson' : 'Screen'}</dt>
              <dd>{@render where()}</dd>
              <dt>App build</dt>
              <dd>{appBuild()}</dd>
            </dl>
          </div>
          <div class="box warn">
            <p>
              <strong>Your report is public.</strong>
              Your report goes to GitHub, where anyone can read or copy it. It includes your message,
              the category, the app version, and the screen or lesson. Do not include names, contact details,
              passwords, or other private information about anyone. To ask us to delete a report, use
              the contact address on the privacy page. Other people may keep copies.
            </p>
          </div>
          {#if !finished}
            <button
              type="submit"
              class="plain primary"
              aria-disabled={unavailable ? 'true' : undefined}
              aria-describedby={!online ? 'report-offline' : undefined}
            >
              {label}
            </button>
          {/if}
        </form>
      {/if}
      <p class="links">
        <!-- A new tab: the form and its draft stay. -->
        <a href={PRIVACY_PATH} target="_blank" rel="noopener">Privacy note, opens in a new tab</a>
        <a href={SECURITY_URL} target="_blank" rel="noopener noreferrer">
          Report a security problem privately, opens in a new tab
        </a>
      </p>
    {/if}
  </div>
</dialog>

<style>
  dialog.sheet {
    box-sizing: border-box;
    color: var(--fg);
    background: var(--bg);
    border: 0;
    border-top: 2px solid var(--line);
    padding: 0;
    width: 100%;
    max-width: 100%;
    max-height: calc(94dvh - var(--keyboard, 0px));
    margin: auto 0 var(--keyboard, 0);
    overflow: hidden;
    text-align: start;
    font-size: 1rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  dialog.sheet[open] {
    display: flex;
    flex-direction: column;
  }
  dialog.sheet::backdrop {
    background: rgb(0 0 0 / 55%);
  }
  @media (min-width: 48rem) {
    dialog.sheet {
      width: min(26rem, 100%);
      height: calc(100dvh - var(--keyboard, 0px));
      max-height: none;
      margin: 0 0 var(--keyboard, 0) auto;
      border-top: 0;
      border-left: 2px solid var(--line);
    }
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.25rem 1rem;
    border-bottom: 1px solid var(--line);
  }
  .body {
    min-height: 0;
    overflow-y: auto;
    padding: 0.5rem 1rem 1.25rem;
  }
  h2,
  h3 {
    font-size: 1.05rem;
    margin: 0.5rem 0;
  }
  p {
    margin: 0.5rem 0;
  }
  .muted {
    color: var(--muted);
    font-size: 0.875rem;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  legend,
  .title {
    display: block;
    font-weight: 600;
    padding: 0;
    margin: 0.5rem 0 0.25rem;
  }
  .option {
    display: flex;
    gap: 0.625rem;
    align-items: center;
    min-height: 44px;
    padding: 0.25rem 0.625rem;
    border: 1px solid var(--line);
    margin-bottom: 0.5rem;
  }
  .option.chosen {
    background: var(--selected);
    font-weight: 600;
  }
  input {
    width: 1.25rem;
    height: 1.25rem;
    flex: none;
    accent-color: var(--accent);
  }
  textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 7.5rem;
    font: inherit;
    line-height: 1.8;
    padding: 0.5rem;
    color: var(--fg);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    resize: vertical;
  }
  textarea[aria-invalid='true'] {
    border: 2px solid var(--bad-text);
  }
  textarea:read-only {
    background: var(--surface);
  }
  .error {
    color: var(--bad-text);
  }
  .box {
    border: 1px solid var(--line);
    background: var(--surface);
    padding: 0.5rem 0.75rem;
    margin: 0.75rem 0;
  }
  .box.warn,
  .box.ok,
  .box.bad {
    border-left-width: 6px;
  }
  .box.warn {
    background: var(--warn-bg);
    color: var(--warn);
    border-color: var(--warn);
  }
  .box.ok {
    background: var(--ok-bg);
    color: var(--ok);
    border-color: var(--ok);
  }
  .box.bad {
    background: var(--bg);
    color: var(--bad-text);
    border-color: var(--bad-text);
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.125rem 0.75rem;
    margin: 0.25rem 0;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  button.plain {
    font: inherit;
    color: var(--fg);
    background: var(--bg);
    min-width: 44px;
    min-height: 44px;
    max-width: 100%;
    padding: 0.375rem 0.875rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  button.primary {
    width: 100%;
    margin-top: 0.5rem;
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
  button.primary[aria-disabled='true'] {
    background: var(--surface);
    color: var(--muted);
    border: 1px dashed var(--line);
    cursor: default;
  }
  a {
    color: var(--accent);
    text-decoration: underline;
  }
  .box.ok a,
  .box.bad a {
    color: inherit;
  }
  .links a {
    display: flex;
    align-items: center;
    min-height: 44px;
  }
</style>
