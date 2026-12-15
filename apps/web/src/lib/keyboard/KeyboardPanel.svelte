<!--
  Stub panel: the keys of the current page and the bottom row, and the message line. Bead 6l7.10
  builds the real panel (header, page buttons, sign row, hold-to-repeat). Keep the event rules:
  a pointer press on the panel does not move focus, and the click rules of spec section 4.2.
-->
<script lang="ts">
  import type { KeyDef } from '@othertongue/lang-te/keyboard';
  import { keyboardText } from '../i18n/en';
  import { createClickRules } from './click-rules';
  import type { KeyboardController } from './controller.svelte';

  let { controller }: { controller: KeyboardController } = $props();

  const rules = createClickRules();
  const language = $derived(controller.loaded?.language);
  const rows = $derived.by(() => {
    if (!language) return [];
    const { pages, bottomRow } = language.layout;
    const page = pages.find((candidate) => candidate.id === controller.page) ?? pages[0];
    return [...(page?.rows ?? []), bottomRow];
  });
  /** These keys show their name. The others show a Telugu glyph. */
  const FUNCTION_ROLES: KeyDef['role'][] = ['space', 'backspace', 'enter', 'hide', 'page'];

  function pointerDown(event: PointerEvent, key: KeyDef) {
    // The main button only. A touch or a pen contact is also button 0.
    if (event.button !== 0) return;
    event.preventDefault();
    rules.pointerDown(key.id);
    controller.press(key);
  }
</script>

<!-- A release outside a key still ends the press. -->
<svelte:window onpointerup={rules.pointerUp} />

<!-- The handlers only keep the focus where it is. The keys are buttons. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  class="keyboard"
  aria-label={keyboardText.panel}
  data-context={controller.context}
  {@attach controller.panelRoot}
  onpointerdown={(event) => event.preventDefault()}
  onmousedown={(event) => event.preventDefault()}
  onfocusout={(event) => controller.focusLeft(event.relatedTarget)}
>
  <p class="message"><span role="status">{controller.message}</span></p>
  {#each rows as row, index (index)}
    <div class="row">
      {#each row as key (key.id)}
        <button
          type="button"
          data-key-id={key.id}
          onpointerdown={(event) => pointerDown(event, key)}
          onpointerleave={() => rules.pointerLeave(key.id)}
          onpointercancel={rules.pointerCancel}
          onclick={(event) => {
            if (rules.click(key.id, event.detail)) controller.press(key);
          }}
        >
          {#if FUNCTION_ROLES.includes(key.role)}
            {language?.keyName(key.nameId)}
          {:else}
            <span class="name">{language?.keyName(key.nameId)} </span><span lang="te">
              {key.glyph}
            </span>
          {/if}
        </button>
      {/each}
    </div>
  {/each}
</section>

<style>
  .keyboard {
    display: grid;
    gap: 5px;
    padding: 6px;
    background: var(--surface);
  }
  .message {
    min-height: 1.5rem;
    margin: 0;
  }
  .row {
    display: flex;
    gap: 5px;
  }
  button {
    flex: 1;
    min-height: 46px;
    font: inherit;
    color: var(--fg);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    touch-action: manipulation;
    user-select: none;
  }
  [lang='te'] {
    font-family: var(--font-te);
  }
  .name {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
