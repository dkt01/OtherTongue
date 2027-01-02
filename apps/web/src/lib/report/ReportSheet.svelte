<!--
  The report form: a sheet at the bottom of a phone, a side panel on a wide screen
  (design/OtherTongue-6l7.38, option B; docs/specs/problem-report.md section 5). A native modal
  dialog keeps the focus in it and closes on Escape. The look is the sheet of the design standard
  (docs/design-standard/components/feedback.md; design/OtherTongue-cdta.1, option B, screen 15).
  It has no motion yet: bead OtherTongue-cdta.22 builds the named motions.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { getAuth } from '../auth/auth.svelte';
  import { PRIVACY_PATH } from '../path/routes';
  import Icon from '../player/Icon.svelte';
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
  let barHeight = $state(0);
  /** What the last press of "Sign in" found. */
  let sessionNote = $state('');

  const outcome = $derived(draft.outcome);
  const count = $derived(textLength(draft.text));
  const expired = $derived(outcome?.kind === 'expired');
  const finished = $derived(outcome?.kind === 'unknown' || expired);
  /** The server refused the words of the message. */
  const badText = $derived(outcome?.kind === 'private');
  /** Not an error of the learner: the amber box. */
  const amber = $derived(outcome?.kind === 'unconfirmed' || outcome?.kind === 'pending');
  const unavailable = $derived(
    !online || draft.sending || draft.waiting || outcome?.kind === 'update',
  );
  /** Why Send is not available. */
  const why = $derived(
    !online
      ? 'report-offline'
      : draft.sending
        ? 'report-sending'
        : unavailable
          ? 'report-message'
          : undefined,
  );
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
    sessionNote = '';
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
    sessionNote = '';
    // The server says that the session ended. Only then does the sign-in page stay.
    const answered = await auth.refresh();
    if (gone) return;
    if (auth.expired) {
      onclose();
      openSignIn();
    } else if (answered) {
      draft.restart();
      sessionNote = 'You are still signed in. You can write your report again.';
      await tick();
      heading.focus();
    } else sessionNote = 'We could not check your sign-in. Try again.';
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
  style:--bar="{barHeight}px"
  aria-labelledby="report-title"
  {onclose}
>
  <div class="bar" bind:offsetHeight={barHeight}>
    <h2 id="report-title" tabindex="-1" bind:this={heading}>Report a problem</h2>
    <button type="button" onclick={() => dialog.close()}>Close</button>
  </div>
  <div class="body">
    <div role="status">
      {#if !online && outcome?.kind !== 'sent'}
        <div class="box warn" id="report-offline">
          <strong>Connect to the internet to send this report.</strong>
          <p>Keep this form open. The app does not save or queue your report.</p>
        </div>
      {/if}
      {#if sessionNote}<p class="box warn">{sessionNote}</p>{/if}
    </div>

    {#if outcome?.kind === 'sent'}
      <div class="box ok">
        <h3 tabindex="-1" bind:this={sentTitle}>Report sent</h3>
        <p>
          Thank you.
          <a href={issueUrl(outcome.issue)} target="_blank" rel="noopener noreferrer">
            See your public report, issue {outcome.issue} (opens in a new tab)
          </a>
        </p>
      </div>
      <button type="button" class="primary" onclick={() => dialog.close()}>
        {at.screen === 'lesson' ? 'Back to the lesson' : 'Close'}
      </button>
    {:else}
      <!-- Here from the start, so that the end of a wait is announced. -->
      <div role="status">
        {#if outcome?.kind === 'limited'}
          <div class="box warn" id="report-message" tabindex="-1" bind:this={message}>
            <p>{draft.waiting ? messageText(outcome) : 'You can try again now.'}</p>
          </div>
        {/if}
      </div>
      {#if outcome && outcome.kind !== 'limited'}
        <div
          class="box {amber ? 'warn' : 'bad'}"
          id="report-message"
          tabindex="-1"
          bind:this={message}
        >
          <p>{messageText(outcome)}</p>
          {#if outcome.kind === 'unknown'}
            <p>
              <a href={ISSUE_LIST_URL} target="_blank" rel="noopener noreferrer">
                See the public issue list (opens in a new tab)
              </a>
            </p>
          {/if}
        </div>
      {/if}

      {#if expired}
        <button
          type="button"
          class="primary"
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
            role="radiogroup"
            aria-labelledby="report-category"
            aria-required="true"
            aria-invalid={draft.missing.category ? 'true' : undefined}
            aria-describedby={draft.missing.category ? 'report-category-error' : undefined}
          >
            <legend id="report-category">What kind of problem?</legend>
            {#each CATEGORIES as [key, name] (key)}
              <label class="option" class:chosen={draft.category === key}>
                <input
                  type="radio"
                  name="category"
                  required
                  value={key}
                  checked={draft.category === key}
                  onchange={() => (draft.category = key)}
                />
                {name}
              </label>
            {/each}
          </fieldset>
          {#if draft.missing.category}
            <p class="error" id="report-category-error">
              <Icon name="alert" /> Choose what kind of problem it is.
            </p>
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
            <p class="error" id="report-text-error">
              <Icon name="alert" /> Write a message of 1 to 2,000 characters.
            </p>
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
          <div role="status">
            {#if draft.sending}
              <p class="muted" id="report-sending">
                Sending… If you close this form now, the report can still be published.
              </p>
            {/if}
          </div>
          {#if !finished}
            <button
              type="submit"
              class="primary"
              aria-disabled={unavailable ? 'true' : undefined}
              aria-describedby={why}
            >
              {label}
            </button>
          {/if}
        </form>
      {/if}
      <p class="links">
        <!-- A new tab: the form and its draft stay. -->
        <a href={PRIVACY_PATH} target="_blank" rel="noopener">Privacy note (opens in a new tab)</a>
        <a href={SECURITY_URL} target="_blank" rel="noopener noreferrer">
          Report a security problem privately (opens in a new tab)
        </a>
      </p>
    {/if}
  </div>
</dialog>

<style>
  /*
   * The sheet (docs/design-standard/components/feedback.md, "Sheet and side panel") and its form
   * (components/input.md, "Text field" and "Check box and radio group"). The form opens in a main
   * page (`.path`) or in a lesson (`.lesson`), and each of them has rules for a dialog and for
   * the parts in it. Thus each rule here names `.sheet`: it has more weight than those rules,
   * and the form has one look in the 2 places.
   */
  dialog.sheet {
    box-sizing: border-box;
    color: var(--s-color-text);
    background: var(--s-color-bg);
    border: 0;
    border-top: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-card) var(--c-shape-radius-card) 0 0;
    padding: 0;
    /* One scroll area for the header and the form. */
    overflow: hidden auto;
    overscroll-behavior: contain;
    /* A focused field does not stop under the part of the header that stays. */
    scroll-padding-top: max(0px, min(var(--bar, 0px), calc(100% - 30rem + var(--bar, 0px))));
    width: 100%;
    max-width: 100%;
    max-height: calc(94dvh - var(--keyboard, 0px));
    margin: auto 0 var(--keyboard, 0);
    text-align: start;
    font-size: var(--c-type-size-body);
    font-weight: var(--c-type-weight-body);
    line-height: var(--c-type-leading-body);
    overflow-wrap: anywhere;
  }
  /* A dialog of a main page is a flex box (auth.css). This one is a block, as in a lesson. */
  dialog.sheet[open] {
    display: block;
  }
  /* An older browser gives `::backdrop` no custom property of the root element. The fallback is
     the value of the token (feedback.md, "Sheet and side panel", rule 7). */
  dialog.sheet::backdrop {
    background: var(--c-color-scrim, #0000008c);
  }
  @media (min-width: 48rem) {
    dialog.sheet {
      width: min(var(--c-layout-width-sheet), 100%);
      height: calc(100dvh - var(--keyboard, 0px));
      max-height: none;
      margin: 0 0 var(--keyboard, 0) auto;
      border-top: 0;
      border-left: var(--c-shape-line) solid var(--s-color-line);
      border-radius: 0;
    }
  }
  /* The header stays only in a sheet of 30rem or more. In a short one (large text, a low window,
     the keyboard) `top` is negative and the header scrolls away with the form. A header of 3
     lines of title is less than 7.5rem high, so a header that stays takes 25% of the sheet or
     less (feedback.md, "Sheet and side panel", rule 6). */
  .sheet .bar {
    position: sticky;
    top: min(0px, calc(100% - 30rem));
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--c-space-2);
    padding: var(--c-space-1) min(var(--c-space-3), 12px) var(--c-space-1)
      min(var(--c-space-4), 16px);
    background: var(--s-color-bg);
    border-bottom: var(--c-shape-line-thin) solid var(--s-color-line-soft);
  }
  .sheet .bar h2 {
    min-width: 0;
  }
  .sheet .bar button {
    flex: none;
    min-height: var(--c-size-target);
  }
  /* The sides do not grow with the text (docs/design-standard/type.md, "Large text and 200%"). */
  .sheet .body {
    padding: var(--c-space-2) min(var(--c-space-4), 16px) var(--c-space-5);
  }
  .sheet h2,
  .sheet h3 {
    margin: var(--c-space-2) 0;
    font-size: var(--c-type-size-section);
    font-weight: var(--c-type-weight-strong);
    line-height: var(--c-type-leading-section);
  }
  .sheet p {
    margin: var(--c-space-2) 0;
  }
  .sheet .muted {
    color: var(--s-color-text-muted);
    font-size: var(--c-type-size-meta);
  }
  /* The focus ring of the pages (path.css and lesson.css), also for a field. */
  .sheet :focus-visible {
    outline: var(--c-shape-focus-width) solid var(--s-color-accent);
    outline-offset: var(--c-shape-focus-gap);
  }
  .sheet fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  .sheet legend,
  .sheet .title {
    display: block;
    font-weight: var(--c-type-weight-strong);
    padding: 0;
    margin: var(--c-space-3) 0 var(--c-space-1);
  }
  /* A choice is a box, and the box is the target (input.md, "Check box and radio group"). */
  .sheet .option {
    display: flex;
    gap: var(--c-space-2);
    align-items: center;
    min-height: var(--c-size-target);
    padding: var(--c-space-1) var(--c-space-3);
    border: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-small);
    background: var(--s-color-card);
    margin-bottom: var(--c-space-2);
    cursor: pointer;
  }
  .sheet .option.chosen {
    background: var(--s-color-accent-soft);
    border-color: var(--s-color-accent);
    font-weight: var(--c-type-weight-strong);
  }
  .sheet fieldset:disabled .option {
    cursor: default;
  }
  /* The ring is around the box. A browser with no `:has()` keeps the ring of the radio button. */
  .sheet .option:has(input:focus-visible) {
    outline: var(--c-shape-focus-width) solid var(--s-color-accent);
    outline-offset: var(--c-shape-focus-gap);
  }
  .sheet .option:has(input:focus-visible) input {
    outline: none;
  }
  /* The margin is for the scroll to a choice that takes the focus: its box is larger than its
     radio button, and the top of the box must not stop under the header that stays. */
  .sheet input {
    width: var(--c-size-check);
    height: var(--c-size-check);
    flex: none;
    margin: 0;
    accent-color: var(--s-color-accent);
    scroll-margin-block: var(--c-size-target);
  }
  .sheet textarea {
    display: block;
    box-sizing: border-box;
    width: 100%;
    min-height: 4.5rem;
    font: inherit;
    line-height: 1.6;
    padding: var(--c-space-2) var(--c-space-3);
    color: var(--s-color-text);
    background: var(--s-color-card);
    border: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-small);
    resize: vertical;
  }
  /* `font: inherit` above must not take away the Telugu font, size and line height (app.css). */
  .sheet textarea:lang(te) {
    font-family: var(--s-script-font);
    font-size: var(--s-script-size-min);
    line-height: 1.8;
  }
  .sheet textarea[aria-invalid='true'] {
    border-color: var(--c-color-wrong-text);
  }
  /* The off look (docs/design-standard/components/README.md, "States of a control"). */
  .sheet textarea:read-only {
    color: var(--s-color-text-muted);
    background: var(--s-color-surface);
    border-color: var(--s-color-line-soft);
  }
  .sheet .error {
    color: var(--c-color-wrong-text);
    font-weight: var(--c-type-weight-emphasis);
  }
  /* The alert icon of an error text. A main page and a lesson give an icon different sizes. */
  .sheet :global(.icon) {
    width: 1.1em;
    height: 1.1em;
  }
  .sheet .box {
    border: var(--c-shape-line-thin) solid var(--s-color-line-soft);
    border-radius: var(--c-shape-radius-small);
    background: var(--s-color-surface);
    padding: var(--c-space-2) var(--c-space-3);
    margin: var(--c-space-3) 0;
  }
  /* A box with a meaning has a thick edge at its start, in the color of its text. The other
     edges do not show. Forced colors paint them, so the box keeps an edge there. */
  .sheet .box.warn,
  .sheet .box.ok,
  .sheet .box.bad {
    border-color: transparent;
    border-inline-start: calc(2 * var(--c-shape-line-strong)) solid;
  }
  .sheet .box.warn {
    background: var(--c-color-draft-fill);
    color: var(--c-color-draft);
  }
  .sheet .box.ok {
    background: var(--c-color-ok-fill);
    color: var(--c-color-ok);
  }
  .sheet .box.bad {
    background: var(--c-color-wrong-fill);
    color: var(--c-color-wrong);
  }
  .sheet dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.125rem var(--c-space-3);
    margin: var(--c-space-1) 0 0;
  }
  .sheet dt {
    color: var(--s-color-text-muted);
  }
  .sheet dd {
    margin: 0;
  }
  /* The second button (docs/design-standard/components/actions.md, "Button"). */
  .sheet button {
    font: inherit;
    font-weight: var(--c-type-weight-control);
    line-height: var(--c-type-leading-heading);
    color: var(--s-color-text);
    background: var(--s-color-card);
    min-width: var(--c-size-target);
    min-height: var(--c-size-control);
    max-width: 100%;
    padding: var(--c-space-2) min(var(--c-space-4), 16px);
    border: var(--c-shape-line) solid var(--s-color-line);
    border-radius: var(--c-shape-radius-control);
    cursor: pointer;
  }
  /* The main button: large and wide. */
  .sheet button.primary {
    width: 100%;
    min-height: var(--c-size-control-large);
    margin-top: var(--c-space-2);
    padding-inline: min(var(--c-space-6), 24px);
    font-size: var(--c-type-size-lead);
    background: var(--s-color-accent);
    border-color: var(--s-color-accent);
    color: var(--s-color-on-accent);
    box-shadow: var(--c-elev-action);
  }
  /* The off look. The button stays in the tab order, and a text says why it does nothing. */
  .sheet button.primary[aria-disabled='true'] {
    background: var(--s-color-surface);
    color: var(--s-color-text-muted);
    border: var(--c-shape-line-thin) solid var(--s-color-line-soft);
    box-shadow: none;
    cursor: default;
  }
  .sheet a {
    color: var(--s-color-accent-text);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .sheet .box.warn a,
  .sheet .box.ok a,
  .sheet .box.bad a {
    color: inherit;
  }
  /* Each link is alone on its line, and it is a target. */
  .sheet .links {
    display: grid;
    justify-items: start;
  }
  .sheet .links a {
    display: inline-flex;
    align-items: center;
    min-height: var(--c-size-target);
  }
  /* Hover: the edge of a button takes the text color, and the underline of a link gets thicker. */
  @media (hover: hover) {
    .sheet button:not([aria-disabled='true']):hover {
      border-color: var(--s-color-text);
    }
    .sheet a:hover {
      text-decoration-thickness: var(--c-shape-line);
    }
  }
  @media (forced-colors: active) {
    /* The fill of the sheet does not show, so the sheet has an edge on each side. The scrim is
       `Canvas`, and the page below stays in view through it. */
    dialog.sheet {
      border: var(--c-shape-line) solid CanvasText;
    }
    dialog.sheet::backdrop {
      background: var(--c-color-scrim, Canvas);
      opacity: 0.7;
    }
    /* A system button: with the token colors `Highlight` and `HighlightText`, the plate that a
       browser paints behind the text hides the label (see app.css). */
    .sheet button.primary:not([aria-disabled='true']) {
      color: ButtonText;
      background: ButtonFace;
      border-color: ButtonBorder;
    }
    /* An off control does not look like a control that is on. */
    .sheet button.primary[aria-disabled='true'],
    .sheet textarea:read-only {
      color: GrayText;
      border-color: GrayText;
    }
    /* Each edge has one color here. The edge of a field with an error is thicker. */
    .sheet textarea[aria-invalid='true'] {
      border-width: var(--c-shape-line-strong);
    }
  }
  /*
   * Motion 11 (docs/design-standard/motion.md): the sheet moves up from the bottom edge of a
   * phone, and in from the right edge on desktop. The scrim fades in. The keyframes are in
   * app.css. The focus does not wait: the sheet is open, and it has the focus, from the start.
   */
  @media (prefers-reduced-motion: no-preference) {
    dialog.sheet[open] {
      --_motion-from: translateY(100%);
      --_motion-o: 1;
      animation: from var(--c-motion-sheet) var(--c-ease-enter) both;
    }
    dialog.sheet[open]::backdrop {
      animation: fade var(--c-motion-sheet) var(--c-ease-fade) both;
    }
    /* Motion 6: a button of the sheet gets smaller while it is pressed. A busy one does not. */
    .sheet button {
      transition: transform var(--c-motion-press) var(--c-ease-enter);
    }
    .sheet button:not([aria-disabled='true']):active {
      position: relative;
      transform: scale(var(--c-motion-press-scale));
    }
    /* A press at the edge of the button still ends on the button (see lesson.css). */
    .sheet button:not([aria-disabled='true']):active::after {
      content: '';
      position: absolute;
      inset: -7%;
    }
    @media (min-width: 48rem) {
      dialog.sheet[open] {
        --_motion-from: translateX(100%);
      }
    }
  }
  /*
   * To close has no motion yet. ReportEntry.svelte and ReportSheetHost.svelte take the sheet out of
   * the page when the dialog closes, so no part is left to move. The focus is back on the page at once.
   *
   * Reduced motion: one fade to open.
   */
  @media (prefers-reduced-motion: reduce) {
    dialog.sheet[open],
    dialog.sheet[open]::backdrop {
      animation: fade var(--c-motion-fade) var(--c-ease-fade) both;
    }
  }
</style>
