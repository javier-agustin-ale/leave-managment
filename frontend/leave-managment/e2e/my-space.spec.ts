import { expect, test } from '@playwright/test';
import { createUser } from './helpers/api';
import { loginAs } from './helpers/auth';

test.describe('My Space Section', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'employee');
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

    await dialog.locator('[data-date="2026-06-20"]').click();
    await dialog.locator('[data-date="2026-06-15"]').click();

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

    await dialog.locator('[data-date="2026-06-15"]').click();
    await dialog.locator('[data-date="2026-06-20"]').click();
    await dialog.locator('[data-date="2026-06-25"]').click();

    await expect(dialog.locator('[data-date="2026-06-25"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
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

  test('navigates to the next calendar month', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-01T12:00:00.000Z'));
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');
    const calendar = dialog.getByRole('region', { name: 'Choose leave dates' });
    const initialHeading = await calendar.getByRole('heading').textContent();

    await calendar.getByRole('button', { name: 'Next month' }).click();
    await expect(calendar.getByRole('heading')).not.toHaveText(initialHeading ?? '');
  });

  test('excludes weekends from working-day calculations', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-01T12:00:00.000Z'));
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');

    await dialog.locator('[data-date="2026-06-13"]').click();
    await dialog.locator('[data-date="2026-06-15"]').click();

    await expect(dialog.getByRole('button', { name: 'Request 1 day' })).toBeEnabled();
  });

  test('clears the selected date range', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-01T12:00:00.000Z'));
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');

    await dialog.locator('[data-date="2026-06-15"]').click();
    await dialog.locator('[data-date="2026-06-19"]').click();
    await dialog.getByRole('button', { name: 'Clear dates' }).click();

    await expect(dialog.getByText('Choose dates')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Request 0 days' })).toBeDisabled();
  });

  test('disables submission when the selected range contains no working days', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-01T12:00:00.000Z'));
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');

    await dialog.locator('[data-date="2026-06-13"]').click();
    await dialog.locator('[data-date="2026-06-14"]').click();

    await expect(dialog.getByRole('button', { name: 'Request 0 days' })).toBeDisabled();
  });

  test('selects a multi-day leave with half-day boundaries', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-01T12:00:00.000Z'));
    await page.getByRole('button', { name: 'Request Leave' }).first().click();

    const dialog = page.getByRole('dialog');

    await dialog.locator('[data-date="2026-06-15"]').click();
    await dialog.locator('[data-date="2026-06-19"]').click();
    await dialog.locator('[data-half-day="start-afternoon"]').click();
    await dialog.locator('[data-half-day="end-morning"]').click();

    await expect(dialog.getByRole('button', { name: 'Request 4 days' })).toBeEnabled();
  });

  test('switches between Overview, Requests, and My Calendar', async ({ page }) => {
    const requestButton = page.getByRole('button', { name: 'Request Leave' }).first();

    await expect(requestButton).toBeVisible();
    await expect(page.getByRole('group', { name: 'Balance year' })).toBeVisible();

    await page.getByRole('button', { name: 'Requests', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'My leave requests' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Balance year' })).toBeHidden();
    await expect(requestButton).toBeVisible();

    await page.getByRole('button', { name: 'My Calendar', exact: true }).click();

    const calendar = page.getByRole('region', { name: 'Personal leave calendar' });
    await expect(calendar).toBeVisible();
    await expect(calendar.getByRole('heading', { name: 'Status legend' })).toBeVisible();
    await expect(requestButton).toBeVisible();

    const monthHeading = calendar.getByRole('heading').first();
    const currentMonth = await monthHeading.textContent();

    await calendar.getByRole('button', { name: 'Next month' }).click();
    await expect(monthHeading).not.toHaveText(currentMonth ?? '');

    await calendar.getByRole('button', { name: 'Today' }).click();
    await expect(monthHeading).toHaveText(currentMonth ?? '');

    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Balance year' })).toBeVisible();
    await expect(requestButton).toBeVisible();
  });

  test('opens the request form from the "no requests yet" empty state', async ({ page }) => {
    const user = await createUser();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Work email').fill(user.email);
    await page.getByLabel('Password').fill(user.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/change-password$/);

    const temporaryPasswordInput = page.getByLabel('Temporary password', {
      exact: true,
    });

    const newPasswordInput = page.getByLabel('New password', {
      exact: true,
    });

    const confirmPasswordInput = page.getByLabel('Confirm new password', {
      exact: true,
    });

    await expect(temporaryPasswordInput).toBeVisible();
    await temporaryPasswordInput.fill(user.password);

    await expect(newPasswordInput).toBeVisible();
    await newPasswordInput.fill('NewEmployee123!');

    await expect(confirmPasswordInput).toBeVisible();
    await confirmPasswordInput.fill('NewEmployee123!');

    const submitButton = page.getByRole('button', {
      name: 'Set new password',
      exact: true,
    });

    await expect(submitButton).toBeVisible();
    await expect(submitButton).toBeEnabled();
    await submitButton.click();

    await expect(page).toHaveURL(/\/my-space$/);

    await page.getByRole('button', { name: 'Requests', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'No leave requests yet' })).toBeVisible();

    await expect(page.getByRole('button', { name: 'Request Leave' })).toHaveCount(2);

    await page.getByRole('button', { name: 'Request Leave' }).last().click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Request time off' })).toBeVisible();
  });

  test('marks the active tab with aria-current', async ({ page }) => {
    const overviewTab = page.getByRole('button', { name: 'Overview', exact: true });
    const requestsTab = page.getByRole('button', { name: 'Requests', exact: true });
    const calendarTab = page.getByRole('button', { name: 'My Calendar', exact: true });

    await expect(overviewTab).toHaveAttribute('aria-current', 'page');
    await expect(requestsTab).not.toHaveAttribute('aria-current', 'page');
    await expect(calendarTab).not.toHaveAttribute('aria-current', 'page');

    await requestsTab.click();
    await expect(requestsTab).toHaveAttribute('aria-current', 'page');
    await expect(overviewTab).not.toHaveAttribute('aria-current', 'page');
    await expect(calendarTab).not.toHaveAttribute('aria-current', 'page');

    await calendarTab.click();
    await expect(calendarTab).toHaveAttribute('aria-current', 'page');
    await expect(overviewTab).not.toHaveAttribute('aria-current', 'page');
    await expect(requestsTab).not.toHaveAttribute('aria-current', 'page');
  });
});
