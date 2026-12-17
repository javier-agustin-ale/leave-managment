import { expect, test } from '@playwright/test';

test.describe('My Space Section', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('Work email').fill('employee1@company.com');
    await page.getByLabel('Password').fill('Employee123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/my-space$/);
  });

  test('opens the leave request form', async ({ page }) => {
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    await expect(page.getByRole('dialog')).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Request time off' })).toBeVisible();
  });

  test('disables submission when no dates are selected', async ({ page }) => {
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');

    await expect(dialog).toBeVisible();

    await expect(dialog.getByText('Choose dates')).toBeVisible();

    await expect(dialog.getByRole('button', { name: 'Request 0 days' })).toBeDisabled();
  });

  test('normalizes the date range when dates are selected in reverse order', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-01T12:00:00.000Z'));
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Select a later date first.
    await dialog.locator('[data-date="2026-06-20"]').click();

    // Select an earlier date second.
    await dialog.locator('[data-date="2026-06-15"]').click();

    // Verify both dates are part of the selected range.
    await expect(dialog.locator('[data-date="2026-06-15"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await expect(dialog.locator('[data-date="2026-06-20"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('starts a new date selection after completing a range', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-01T12:00:00.000Z'));

    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');

    // Complete the first date range.
    await dialog.locator('[data-date="2026-06-15"]').click();
    await dialog.locator('[data-date="2026-06-20"]').click();

    // Select another date to start a new range.
    await dialog.locator('[data-date="2026-06-25"]').click();

    // The new date should be selected.
    await expect(dialog.locator('[data-date="2026-06-25"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // The previous range should no longer be selected.
    await expect(dialog.locator('[data-date="2026-06-15"]')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await expect(dialog.locator('[data-date="2026-06-20"]')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  test('selects a date range in chronological order', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-01T12:00:00.000Z'));

    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');

    await dialog.locator('[data-date="2026-06-15"]').click();
    await dialog.locator('[data-date="2026-06-20"]').click();

    await expect(dialog.locator('[data-date="2026-06-15"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await expect(dialog.locator('[data-date="2026-06-20"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('closes the leave request form with Escape', async ({ page }) => {
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');

    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(dialog).not.toBeVisible();
  });
});
