/**
 * Connects one native `<input>` or `<textarea>` to the keyboard (keyboard spec section 4.1):
 * `<input bind:value {@attach keyboardTarget({ lang: 'te' })} />`.
 *
 * Bead 6l7.12 adds the `inputmode` and mode logic, the per-field toggle and its hint.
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

export function keyboardTarget(options: KeyboardTargetOptions, controller = keyboard) {
  return (field: KeyboardField): (() => void) => {
    const attached: AttachedField = { options, composing: false };
    const listeners = new AbortController();
    const on = (target: EventTarget, type: string, listener: (event: Event) => void) =>
      target.addEventListener(type, listener, { signal: listeners.signal });
    const endComposing = () => (attached.composing = false);

    on(field, 'focusin', () => void controller.focus(field));
    on(field, 'focusout', (event) => {
      endComposing();
      controller.focusLeft((event as FocusEvent).relatedTarget);
    });
    on(field, 'keydown', (event) => {
      const { key, altKey, ctrlKey, metaKey, shiftKey } = event as KeyboardEvent;
      if (key !== 'ArrowDown' || !altKey || ctrlKey || metaKey || shiftKey) return;
      event.preventDefault();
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

    // An attachment is an effect. It must not run again when the controller changes.
    untrack(() => {
      controller.attach(field, attached);
      dock.controller = controller;
      if (document.activeElement === field) void controller.focus(field);
    });

    return () => {
      listeners.abort();
      field.removeAttribute('aria-keyshortcuts');
      untrack(() => controller.release(field));
    };
  };
}
