// The way back of a detail page (docs/design-standard/components/navigation.md, "Way back"): a
// quiet button with the back icon, as the first item of the page. The specs of Settings, the
// lesson page, the dictionary entry and the culture note use this check. Bead OtherTongue-cdta.65.
import { expect, type Locator, type Page } from '@playwright/test';
import { box, tokenColor } from './computed';

/** The drawing of the back icon (src/lib/path/PathIcon.svelte). */
const BACK_ICON = 'M19 12H5M11 6l-6 6 6 6';
const NO_COLOR = 'rgba(0, 0, 0, 0)';

/** `back` is the first control of `main`, and it is a quiet button with the back icon. */
export async function expectWayBack(page: Page, back: Locator) {
  // A part of `main` can be hidden: the list of the Dictionary is, below an entry on a phone.
  const first = await back.evaluate(
    (control) =>
      control ===
      [...document.querySelectorAll('main a, main button')].find((item) => item.checkVisibility()),
  );
  expect(first, 'the way back is the first control of main').toBe(true);

  // The back icon is a decoration: the label is the name of the control.
  const icon = back.locator('svg');
  await expect(icon).toHaveCount(1);
  await expect(icon).toHaveAttribute('aria-hidden', 'true');
  await expect(icon.locator('path')).toHaveAttribute('d', BACK_ICON);
  // The icon is before the label: it is the first child node that is an element or text with a
  // letter. `firstElementChild` does not show this, because it skips the text of the label.
  const lead = await back.evaluate(
    (control) =>
      [...control.childNodes].find(
        (node) =>
          node.nodeType === Node.ELEMENT_NODE ||
          (node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== ''),
      )?.nodeName,
  );
  expect(lead, 'the icon is before the label').toBe('svg');
  const label = await back.evaluate((control) => control.textContent!.trim());
  expect(label).toMatch(/^Back\b/);
  expect((await box(icon)).width).toBeGreaterThanOrEqual(16);

  // The quiet button (components/actions.md): no fill, no edge, the text color of an action, an
  // underline, and sides of `--c-space-1`. The icon has the color of the label.
  const text = await tokenColor(page, '--s-color-accent-text');
  await expect(back).toHaveCSS('color', text);
  await expect(icon).toHaveCSS('stroke', text);
  await expect(back).toHaveCSS('background-color', NO_COLOR);
  await expect(back).toHaveCSS('border-top-color', NO_COLOR);
  await expect(back).toHaveCSS('font-weight', '600');
  await expect(back).toHaveCSS('text-decoration-line', 'underline');
  await expect(back).toHaveCSS('padding-left', '4px');

  // The target is 44 px or more each way.
  const control = await box(back);
  expect(control.height).toBeGreaterThanOrEqual(44);
  expect(control.width).toBeGreaterThanOrEqual(44);

  // The keyboard gets to it, and the focus ring shows.
  await back.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(back).not.toBeFocused();
  await page.keyboard.press('Tab');
  await expect(back).toBeFocused();
  await expect(back).toHaveCSS('outline-style', 'solid');
  await expect(back).toHaveCSS('outline-width', '3px');
}
