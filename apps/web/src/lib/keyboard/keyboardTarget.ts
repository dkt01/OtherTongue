/**
 * Connects one native `<input>` or `<textarea>` to the keyboard (keyboard spec section 4.1):
 * `<input bind:value {@attach keyboardTarget({ lang: 'te' })} />`.
 *
 * The controller keeps the `inputmode` and the hint reference of the field up to date (`watch`).
 */

import { untrack } from 'svelte';
import {
  keyboard,
  toggleOf,
  type AttachedField,
  type KeyboardField,
  type KeyboardTargetOptions,
} from './controller.svelte';
import { dock } from './dock.svelte';
import { typesCharacter } from './physical-keys';

/**
 * Loads the engine, the layout and the panel before the panel first opens (keyboard spec section 9,
 * rule 2). A failed load says nothing here: the open loads again, and it shows the error.
 */
export async function preloadKeyboard() {
  const [engine] = await Promise.allSettled([
    import('@othertongue/lang-te/keyboard'),
    import('./KeyboardPanel.svelte'),
  ]);
  return engine.status === 'fulfilled' ? engine.value : null;
}

let warmed = false;

/**
 * Lays out the key glyphs one time, out of sight. The first layout of Telugu text in a page is
 * slow, and without this the first open of the panel pays for it (section 9).
 */
async function warmKeyboard(): Promise<void> {
  const layout = (await preloadKeyboard())?.teluguLayout;
  if (!layout || warmed) return;
  warmed = true;
  const probe = document.createElement('span');
  probe.setAttribute('aria-hidden', 'true');
  probe.lang = 'te';
  probe.style.cssText =
    'position:absolute;top:0;left:0;visibility:hidden;font:24px/1.8 var(--s-script-font)';
  probe.textContent = layout.pages.flatMap((page) => page.rows.flat().map((k) => k.glyph)).join('');
  document.body.append(probe);
  void probe.offsetWidth; // Forces the layout now.
  probe.remove();
}

/** Safari has no `requestIdleCallback`. */
function whenIdle(task: () => void): void {
  if ('requestIdleCallback' in window) requestIdleCallback(task, { timeout: 2000 });
  else setTimeout(task);
}

export function keyboardTarget(options: KeyboardTargetOptions, controller = keyboard) {
  return (field: KeyboardField): (() => void) => {
    const attached: AttachedField = { options, composing: false };
    const listeners = new AbortController();
    const on = (target: EventTarget, type: string, listener: (event: Event) => void) =>
      target.addEventListener(type, listener, { signal: listeners.signal });
    const endComposing = () => (attached.composing = false);

    whenIdle(() => void warmKeyboard());

    on(field, 'focusin', () => {
      // A focus can come before the idle time. The panel file then loads beside the engine.
      void preloadKeyboard();
      controller.describeHint(field);
      void controller.focus(field);
    });
    // A tap on a field that a physical key collapsed brings the panel back (decision Q14).
    on(field, 'pointerdown', () => controller.reveal(field));
    on(field, 'focusout', (event) => {
      endComposing();
      controller.focusLeft((event as FocusEvent).relatedTarget);
    });
    on(field, 'keydown', (event) => {
      const { key, altKey, ctrlKey, metaKey, shiftKey } = event as KeyboardEvent;
      if (typesCharacter(event as KeyboardEvent)) return controller.collapseForKeys(field);
      if (key !== 'ArrowDown' || !altKey || ctrlKey || metaKey || shiftKey) return;
      event.preventDefault();
      controller.noteShortcutUsed();
      void controller.focusPanel(field);
    });
    on(field, 'compositionstart', () => (attached.composing = true));
    on(field, 'compositionend', endComposing);
    on(field, 'input', () => {
      if (controller.target === field) controller.refresh();
    });
    // Q13: all engines send `selectionchange` to the document.
    on(document, 'selectionchange', () => {
      if (document.activeElement === field) controller.refresh();
    });
    // The toggle can render after the field, so find it when the event happens.
    const onToggle = (type: string, listener: (event: Event) => void) =>
      on(document, type, (event) => {
        if (toggleOf(field)?.contains(event.target as Node)) listener(event);
      });
    onToggle('pointerdown', endComposing);
    onToggle('click', endComposing);
    onToggle('focusout', (event) => {
      if (controller.target === field) {
        controller.focusLeft((event as FocusEvent).relatedTarget);
      }
    });
    field.setAttribute('aria-keyshortcuts', 'Alt+ArrowDown');
    const unwatch = controller.watch(field);

    // An attachment is an effect. It must not run again when the controller changes.
    untrack(() => {
      controller.attach(field, attached);
      dock.controller = controller;
      if (document.activeElement === field) void controller.focus(field);
    });

    return () => {
      listeners.abort();
      unwatch();
      field.removeAttribute('aria-keyshortcuts');
      untrack(() => controller.release(field));
    };
  };
}
