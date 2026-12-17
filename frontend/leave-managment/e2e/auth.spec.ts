import { expect, test } from '@playwright/test';

test.describe('Login page', () => {
  test('displays the login form correctly', async ({ page }) => {
    await page.goto('/login');

    // Verify the page heading
    await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();

    // Verify the form fields
    await expect(page.getByLabel('Work email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();

    // Verify the submit button
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

    // Verify demo account options
    await expect(
      page.getByRole('button', {
        name: 'Fill Employee demo credentials',
      }),
    ).toBeVisible();
  });
});
