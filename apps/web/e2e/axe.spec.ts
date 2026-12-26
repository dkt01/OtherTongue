import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openHome } from './lib/course';
import { atRest } from './lib/motion';

// WCAG 2.0 to 2.2, levels A and AA. axe finds only a part of all accessibility problems.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Contrast differs between the themes, so scan both.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`the app has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openHome(page);
    // A page that did not mount has almost nothing to report.
    await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();

    const results = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();

    // One line for each element, so that the CI log says what to fix.
    const violations = results.violations.flatMap((v) =>
      v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
    );
    expect(violations).toEqual([]);
    expect(results.passes.map((p) => p.id)).toContain('color-contrast');
  });
}
