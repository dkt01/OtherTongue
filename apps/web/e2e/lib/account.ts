/** Helpers of the tests of the account screens, with a pretend API. */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { atRest } from './motion';
import { E2E_USER } from './signed-in';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  const violations = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(violations).toEqual([]);
}

export const SESSION = {
  user_id: E2E_USER.userId,
  username: E2E_USER.username,
  roles: ['student'],
  recovery_codes_left: 10,
  deletion_notice: false,
};

/** Answers one auth route. `page.route` sees no request of a service worker. */
export const answer = (page: Page, path: string, status: number, body: unknown, headers = {}) =>
  page.route(`**/api/v1/auth/${path}`, (route) => route.fulfill({ status, json: body, headers }));

export const summary = (page: Page) => page.locator('.error-summary');

/** Where the focus is after the next Tab press. */
export async function tabTo(page: Page, name: string) {
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus'), name).toHaveAccessibleName(name);
}
