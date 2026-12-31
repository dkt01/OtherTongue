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
 * Loads the engine (which holds the layout) and the panel before the panel first opens (keyboard
 * spec section 9, rule 2). If the load fails, this function does not report the error. Opening the
 * panel loads again and shows the error.
 */
export async function preloadKeyboard(): Promise<void> {
  await Promise.allSettled([
    import('@othertongue/lang-te/keyboard'),
    import('./KeyboardPanel.svelte'),
  ]);
}

/**
 * Some browsers, such as Safari, have no `requestIdleCallback`. The load then starts after the
 * current task.
 */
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

    whenIdle(() => void preloadKeyboard());

    on(field, 'focusin', () => {
      // A focus can come before the idle time. The engine and the panel then load at the same time.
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
      if (controller.target !== field) return;
      controller.refresh();
      // The system keyboard scrolls to the caret. A key of the panel does not.
      controller.showCaretLine(field);
    });
    // Q13: all engines send `selectionchange` to the document.
    on(document, 'selectionchange', () => {
      if (document.activeElement !== field) return;
      controller.refresh();
      controller.followCaret(field);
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
      if (document.activeElement === field) {
        // No `focusin` comes for a field that already has the focus.
        void preloadKeyboard();
        void controller.focus(field);
      }
    });

    return () => {
      listeners.abort();
      unwatch();
      field.removeAttribute('aria-keyshortcuts');
      untrack(() => controller.release(field));
    };
  };
}
