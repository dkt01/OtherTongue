import { untrack } from 'svelte';

/**
 * Panel placement (keyboard spec section 5.3, rules 1 and 2). The dock is fixed to the bottom.
 * While the panel is open, the scroll container gets bottom padding equal to the panel height,
 * and the target field scrolls into view above the panel, so that the panel never hides the
 * focused field (WCAG 2.4.11). Rule 3, the height cap, is in the panel (KB-6). Rule 3 also asks
 * for the caret line of a field that is taller than the space: the `revealed` step does that.
 */

export interface Placement {
  /** The panel height changed. Pass 0 or call `release` when the panel closes. */
  setHeight(height: number): void;
  /** Scroll the field into view, above the panel. */
  reveal(field: Element | null): void;
  /** Give the scroll container its own padding back. */
  release(): void;
}

/** `scroller` is the element that scrolls the page: the root element, unless the app shell scrolls. */
export function createPlacement(
  scroller: HTMLElement = document.documentElement,
  /** Runs after a reveal, for what `scrollIntoView` cannot do (rule 3: the caret line). */
  revealed: (field: Element) => void = () => {},
): Placement {
  const before = { padding: '', scrollPadding: '' };
  let active = false;

  function release(): void {
    if (!active) return;
    active = false;
    scroller.style.paddingBottom = before.padding;
    scroller.style.scrollPaddingBottom = before.scrollPadding;
  }

  return {
    setHeight(height) {
      if (!(height > 0)) return release();
      if (!active) {
        active = true;
        before.padding = scroller.style.paddingBottom;
        before.scrollPadding = scroller.style.scrollPaddingBottom;
      }
      scroller.style.paddingBottom = `${height}px`;
      // `scrollIntoView` keeps this distance from the edge, so the field stops above the panel.
      scroller.style.scrollPaddingBottom = `${height}px`;
    },
    reveal(field) {
      if (!field) return;
      field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      revealed(field);
    },
    release,
  };
}

/**
 * Svelte attachment for the fixed dock element. It follows the height of the element with a
 * ResizeObserver, and reveals the field when the panel opens or the field changes.
 */
export function placeDock(getField: () => Element | null, placement = createPlacement()) {
  return (dock: HTMLElement): (() => void) => {
    // Reveal only when the panel opens, the target field changes or the panel grows. A shrink
    // (for example the user scrolled and a row hid) must not pull the page back to the field.
    let lastHeight = 0;
    let lastField: Element | null = null;
    const update = (): void => {
      const height = dock.offsetHeight;
      const field = untrack(getField);
      const grew = height > lastHeight;
      const fieldChanged = field !== lastField;
      lastHeight = height;
      lastField = field;
      placement.setHeight(height);
      // The step after the reveal reads reactive state: the attachment must not depend on it.
      if (grew || fieldChanged) untrack(() => placement.reveal(field));
    };
    const observer = new ResizeObserver(update);
    observer.observe(dock);
    update();
    // `getField` is read with `untrack`, so a target change does not re-run this attachment, which
    // would release and re-pad the page. KeyboardDock reveals a new target in its own effect.
    return () => {
      observer.disconnect();
      placement.release();
    };
  };
}
