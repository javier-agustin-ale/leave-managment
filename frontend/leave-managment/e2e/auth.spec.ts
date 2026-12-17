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

  test('allows an employee to log in successfully', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('Work email').fill('employee1@company.com');
    await page.getByLabel('Password').fill('Employee123!');

    await page.getByRole('button', { name: 'Sign in' }).click();

    // Verify successful navigation
    await expect(page).toHaveURL(/\/my-space$/);

    // Verify the authenticated page is rendered
    await expect(page.getByRole('heading', { name: 'My Space' })).toBeVisible();

    await expect(page.getByRole('button', { name: 'Request Leave' }).first()).toBeVisible();
  });
});
