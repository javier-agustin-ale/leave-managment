import { expect, test, type Page } from '@playwright/test';
import { createUser, type TestUser } from './helpers/api';

const INITIAL_PASSWORD = 'InitialPassword123!';
const UPDATED_PASSWORD = 'UpdatedPassword456!';

/**
 * Creates a fresh account, signs in with its temporary password,
 * and completes the mandatory first-login password change.
 */
async function createAuthenticatedUser(page: Page): Promise<TestUser> {
  const user = await createUser();

  await page.goto('/login');
  await page.getByLabel('Work email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/change-password$/);

  await page.getByLabel('Temporary password', { exact: true }).fill(user.password);
  await page.getByLabel('New password', { exact: true }).fill(INITIAL_PASSWORD);
  await page.getByLabel('Confirm new password', { exact: true }).fill(INITIAL_PASSWORD);

  await page.getByRole('button', { name: 'Set new password' }).click();

  await expect(page).toHaveURL(/\/my-space$/);

  return user;
}

/** Opens the password-change modal from the global account menu. */
async function openChangePasswordModal(page: Page) {
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Change password' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  return dialog;
}

test.describe('Authentication: password management', () => {
  test('keeps the submit button disabled until the form is valid', async ({ page }) => {
    await createAuthenticatedUser(page);
    const dialog = await openChangePasswordModal(page);

    const submitButton = dialog.getByRole('button', {
      name: 'Change password',
      exact: true,
    });

    // The button must be disabled when all fields are empty.
    await expect(submitButton).toBeDisabled();

    // Filling only the current password is not enough.
    await dialog.getByLabel('Current password', { exact: true }).fill(INITIAL_PASSWORD);
    await expect(submitButton).toBeDisabled();

    // A valid new password is still insufficient without confirmation.
    await dialog.getByLabel('New password', { exact: true }).fill(UPDATED_PASSWORD);
    await expect(submitButton).toBeDisabled();

    // A mismatched confirmation must keep the button disabled.
    await dialog.getByLabel('Confirm new password', { exact: true }).fill('DifferentPassword789!');
    await expect(submitButton).toBeDisabled();

    // The button becomes enabled only when all fields are valid
    // and both new password fields match.
    await dialog.getByLabel('Confirm new password', { exact: true }).fill(UPDATED_PASSWORD);
    await expect(submitButton).toBeEnabled();
  });

  test('changes the password and rejects the previous password on the next login', async ({
    page,
  }) => {
    const user = await createAuthenticatedUser(page);
    const dialog = await openChangePasswordModal(page);

    await dialog.getByLabel('Current password', { exact: true }).fill(INITIAL_PASSWORD);
    await dialog.getByLabel('New password', { exact: true }).fill(UPDATED_PASSWORD);
    await dialog.getByLabel('Confirm new password', { exact: true }).fill(UPDATED_PASSWORD);

    await dialog
      .getByRole('button', {
        name: 'Change password',
        exact: true,
      })
      .click();

    await expect(dialog).not.toBeVisible();

    // The old password must no longer authenticate the account.
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Work email').fill(user.email);
    await page.getByLabel('Password').fill(INITIAL_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(
      page.getByText('That email and password don’t match. Please try again.'),
    ).toBeVisible();

    // The new password must authenticate the same account.
    await page.getByLabel('Password').fill(UPDATED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/my-space$/);
  });

  test('shows an error when the current password is incorrect', async ({ page }) => {
    await createAuthenticatedUser(page);
    const dialog = await openChangePasswordModal(page);

    await dialog.getByLabel('Current password', { exact: true }).fill('WrongPassword123!');
    await dialog.getByLabel('New password', { exact: true }).fill(UPDATED_PASSWORD);
    await dialog.getByLabel('Confirm new password', { exact: true }).fill(UPDATED_PASSWORD);

    await dialog
      .getByRole('button', {
        name: 'Change password',
        exact: true,
      })
      .click();

    await expect(dialog.getByRole('alert')).toHaveText('Current password is incorrect');
    await expect(dialog).toBeVisible();
  });

  test('rejects a password confirmation mismatch', async ({ page }) => {
    await createAuthenticatedUser(page);
    const dialog = await openChangePasswordModal(page);

    await dialog.getByLabel('Current password', { exact: true }).fill(INITIAL_PASSWORD);
    await dialog.getByLabel('New password', { exact: true }).fill(UPDATED_PASSWORD);
    await dialog.getByLabel('Confirm new password', { exact: true }).fill('DifferentPassword789!');

    await dialog
      .getByRole('button', {
        name: 'Change password',
        exact: true,
      })
      .click();

    await expect(dialog.getByRole('alert')).toHaveText('The passwords do not match.');
    await expect(dialog).toBeVisible();
  });

  test('rejects a new password shorter than eight characters', async ({ page }) => {
    await createAuthenticatedUser(page);
    const dialog = await openChangePasswordModal(page);

    await dialog.getByLabel('Current password', { exact: true }).fill(INITIAL_PASSWORD);
    await dialog.getByLabel('New password', { exact: true }).fill('short');
    await dialog.getByLabel('Confirm new password', { exact: true }).fill('short');

    await dialog
      .getByRole('button', {
        name: 'Change password',
        exact: true,
      })
      .click();

    await expect(
      dialog.getByText('Your password must contain at least 8 characters.'),
    ).toBeVisible();

    await expect(dialog).toBeVisible();
  });

  test('rejects reusing the current password', async ({ page }) => {
    await createAuthenticatedUser(page);
    const dialog = await openChangePasswordModal(page);

    await dialog.getByLabel('Current password', { exact: true }).fill(INITIAL_PASSWORD);
    await dialog.getByLabel('New password', { exact: true }).fill(INITIAL_PASSWORD);
    await dialog.getByLabel('Confirm new password', { exact: true }).fill(INITIAL_PASSWORD);

    await dialog
      .getByRole('button', {
        name: 'Change password',
        exact: true,
      })
      .click();

    await expect(dialog.getByRole('alert')).toHaveText(
      'Your new password must be different from your current password.',
    );

    await expect(dialog).toBeVisible();
  });
});
