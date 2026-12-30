import { expect, test } from '@playwright/test';
import { setCompanyEmailEnabled, setUserEmailPreference } from './helpers/api';
import { loginAs } from './helpers/auth';

// These tests change data that is shared (one company setting, one user preference),
// so they run one after another and each one starts from a known state.
test.describe.configure({ mode: 'serial' });

test.describe('Notification preferences', () => {
  test.beforeEach(async ({ page }) => {
    // Known starting point: the company allows email and the employee has it on.
    await setCompanyEmailEnabled(true);
    await setUserEmailPreference('employee', true);

    await loginAs(page, 'employee');
    await page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: 'Notification Preferences' })
      .click();

    await expect(page).toHaveURL(/\/settings\/notifications$/);
  });

  test('shows the email and Slack notification cards', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Notification preferences' })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Email notifications' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Slack notifications' })).toBeVisible();

    const toggle = page.getByRole('checkbox', { name: 'Enable email notifications' });
    await expect(toggle).toBeEnabled();
    await expect(toggle).toBeChecked();
  });

  test('turns email notifications off and confirms it was saved', async ({ page }) => {
    const toggle = page.getByRole('checkbox', { name: 'Enable email notifications' });

    await toggle.uncheck();

    await expect(
      page.getByText('Your email notification preference has been saved.'),
    ).toBeVisible();
    await expect(toggle).not.toBeChecked();
  });

  test('keeps the saved preference after reloading the page', async ({ page }) => {
    const toggle = page.getByRole('checkbox', { name: 'Enable email notifications' });

    await toggle.uncheck();

    await expect(
      page.getByText('Your email notification preference has been saved.'),
    ).toBeVisible();
    await expect(toggle).not.toBeChecked();

    await page.reload();

    await expect(page.getByRole('heading', { name: 'Email notifications' })).toBeVisible();
    await expect(
      page.getByRole('checkbox', { name: 'Enable email notifications' }),
    ).not.toBeChecked();
  });

  test('turns email notifications back on', async ({ page }) => {
    const toggle = page.getByRole('checkbox', { name: 'Enable email notifications' });

    // Turn notifications off through the UI first.
    await toggle.uncheck();

    await expect(
      page.getByText('Your email notification preference has been saved.'),
    ).toBeVisible();
    await expect(toggle).not.toBeChecked();

    // Confirm the disabled preference survives a reload.
    await page.reload();

    const reloadedToggle = page.getByRole('checkbox', {
      name: 'Enable email notifications',
    });

    await expect(reloadedToggle).not.toBeChecked();

    // Turn notifications back on.
    await reloadedToggle.check();

    await expect(
      page.getByText('Your email notification preference has been saved.'),
    ).toBeVisible();
    await expect(reloadedToggle).toBeChecked();
  });

  test('disables the toggle when the administrator has turned email off', async ({ page }) => {
    await setCompanyEmailEnabled(false);
    await page.reload();

    await expect(page.getByRole('checkbox', { name: 'Enable email notifications' })).toBeDisabled();
    await expect(
      page.getByText('Email notifications are currently disabled by your company administrator.', {
        exact: false,
      }),
    ).toBeVisible();
  });

  test('restores the previous choice when saving fails', async ({ page }) => {
    // Simulate the server failing. This is the only mocked call, because a real
    // backend error is hard to trigger on purpose.
    await page.route('**/notifications/my-preferences', async (route) => {
      if (route.request().method() === 'PATCH') {
        await route.fulfill({ status: 500, body: 'Internal Server Error' });
        return;
      }
      await route.continue();
    });

    const toggle = page.getByRole('checkbox', { name: 'Enable email notifications' });

    // click() instead of uncheck(): uncheck() would fail because the app puts the box back.
    await toggle.click();

    await expect(
      page.getByText('Unable to save your preference. Your previous choice is unchanged.'),
    ).toBeVisible();
    await expect(toggle).toBeChecked();
  });
});
