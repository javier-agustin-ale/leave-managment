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

  test('displays an error when login credentials are invalid', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('Work email').fill('employee1@company.com');
    await page.getByLabel('Password').fill('WrongPassword123!');

    await page.getByRole('button', { name: 'Sign in' }).click();

    // Verify the error message
    await expect(
      page.getByText('That email and password don’t match. Please try again.'),
    ).toBeVisible();

    // Verify the user remains on the login page
    await expect(page).toHaveURL(/\/login$/);
  });

  test('shows validation errors when submitting an empty form', async ({ page }) => {
    await page.goto('/login');

    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Enter your email address.')).toBeVisible();
    await expect(page.getByText('Enter your password.')).toBeVisible();

    await expect(page).toHaveURL(/\/login$/);
  });

  test('shows a validation error when the email format is invalid', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('Work email').fill('invalid-email');
    await page.getByLabel('Password').fill('Employee123!');

    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Enter a valid email address.')).toBeVisible();

    await expect(page).toHaveURL(/\/login$/);
  });

  test('redirects unauthenticated users to the login page', async ({ page }) => {
    await page.goto('/my-space');

    await expect(page).toHaveURL(/\/login(?:\?.*)?$/);

    await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
  });

  test('keeps the user authenticated after refreshing the page', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('Work email').fill('employee1@company.com');
    await page.getByLabel('Password').fill('Employee123!');

    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/my-space$/);

    // Simulate a browser refresh
    await page.reload();

    await expect(page.getByRole('heading', { name: 'My Space' })).toBeVisible();

    await expect(page).toHaveURL(/\/my-space$/);
  });
});
