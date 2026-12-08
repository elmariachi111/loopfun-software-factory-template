// End-to-end tests: the built app in a real browser. Role-based locators only, so the
// tests double as a basic accessibility check; axe scans each page state on top.

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function expectNoAccessibilityViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`)).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
});

test('an order can be paid and shipped', async ({ page }) => {
  const row = page.getByRole('row', { name: /ord_1002/ });
  await expect(row.getByText('placed', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Pay order ord_1002' }).click();
  await expect(row.getByText('paid', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Ship order ord_1002' }).click();
  await expect(row.getByText('shipped', { exact: true })).toBeVisible();
  await expect(row.getByRole('button')).toHaveCount(0);
});

test('a placed order can be cancelled', async ({ page }) => {
  const row = page.getByRole('row', { name: /ord_1002/ });
  await page.getByRole('button', { name: 'Cancel order ord_1002' }).click();
  await expect(row.getByText('cancelled', { exact: true })).toBeVisible();
});

test('the receipt shows the order total', async ({ page }) => {
  const row = page.getByRole('row', { name: /ord_1002/ });
  await page.getByLabel('Receipt for order ord_1002').click();
  await expect(row.getByText(/Total\s+€33\.99/)).toBeVisible();
});

test('the orders page has no detectable accessibility violations', async ({ page }) => {
  await expectNoAccessibilityViolations(page);
});
