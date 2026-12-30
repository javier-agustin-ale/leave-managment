import { expect, test, type Page } from '@playwright/test';
import { createUser, uniqueId } from './helpers/api';
import { loginAs } from './helpers/auth';

// Every test creates its own users with unique emails, and never edits or deactivates the
// seeded accounts, so the tests do not depend on each other or on earlier runs.

async function openManageUsers(page: Page) {
  await loginAs(page, 'admin');
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Manage Users' })
    .click();

  await expect(page).toHaveURL(/\/admin\/users$/);
  await expect(page.getByRole('heading', { name: 'Manage Users' })).toBeVisible();
}

function rowFor(page: Page, text: string) {
  return page.getByRole('row').filter({ hasText: text });
}

/** Signs out and signs in again through the real login form. */
async function signInAs(page: Page, email: string, password: string) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Manage Users: list and filters', () => {
  test.beforeEach(async ({ page }) => {
    await openManageUsers(page);
  });

  test('lists the seeded users with their role, team leader and status', async ({ page }) => {
    const admin = rowFor(page, 'admin@company.com');
    await expect(admin).toContainText('System Administrator');
    await expect(admin).toContainText('ADMINISTRATOR');
    await expect(admin).toContainText('Active');

    const leader = rowFor(page, 'leader@company.com');
    await expect(leader).toContainText('TEAM_LEADER');

    const employee = rowFor(page, 'employee1@company.com');
    await expect(employee).toContainText('Employee One');
    await expect(employee).toContainText('EMPLOYEE');
    await expect(employee.getByRole('cell').nth(2)).toHaveText('Team Leader');
    await expect(employee).toContainText('20 days');
  });

  test('filters the list by name or email', async ({ page }) => {
    await page.getByLabel('Search users').fill('employee1@company');

    await expect(rowFor(page, 'employee1@company.com')).toBeVisible();
    await expect(rowFor(page, 'leader@company.com')).toHaveCount(0);
    await expect(page.getByText('1 user shown')).toBeVisible();

    await page.getByLabel('Search users').fill('nobody-has-this-name');

    await expect(page.getByRole('heading', { name: 'No matching users' })).toBeVisible();
  });

  test('filters the list by role', async ({ page }) => {
    await page.getByLabel('Role', { exact: true }).selectOption({ label: 'Team Leader' });

    await expect(rowFor(page, 'leader@company.com')).toBeVisible();
    await expect(rowFor(page, 'employee1@company.com')).toHaveCount(0);
    await expect(rowFor(page, 'admin@company.com')).toHaveCount(0);
  });
});

test.describe('Manage Users: create', () => {
  test.beforeEach(async ({ page }) => {
    await openManageUsers(page);
  });

  test('creates a user and displays the account in the users list', async ({ page }) => {
    const id = uniqueId();
    const email = `e2e.create.${id}@company.com`;
    const firstName = 'E2E Created';
    const lastName = id;
    const fullName = `${firstName} ${lastName}`;

    await page.getByRole('button', { name: 'Add User' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Add user' })).toBeVisible();

    await dialog.getByLabel('First name').fill(firstName);
    await dialog.getByLabel('Last name').fill(lastName);
    await dialog.getByLabel('Email address').fill(email);
    await dialog.getByLabel('Team leader').selectOption({ label: 'Team Leader · TEAM_LEADER' });
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(page.getByText('User created successfully.')).toBeVisible();
    await expect(dialog).not.toBeVisible();

    const row = rowFor(page, email);
    await expect(row).toContainText(fullName);
    await expect(row).toContainText('EMPLOYEE');
    await expect(row.getByRole('cell').nth(2)).toHaveText('Team Leader');

    // Creating a user does not sign the administrator out or navigate away.
    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(page.getByRole('heading', { name: 'Manage Users' })).toBeVisible();
  });

  test('shows validation errors for an empty form', async ({ page }) => {
    await page.getByRole('button', { name: 'Add User' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(dialog.getByText('Enter the employee’s first name.')).toBeVisible();
    await expect(dialog.getByText('Enter the employee’s last name.')).toBeVisible();
    await expect(dialog.getByText('Enter an email address.')).toBeVisible();

    // Nothing was sent, so the dialog stays open.
    await expect(dialog).toBeVisible();
  });

  test('rejects an invalid email', async ({ page }) => {
    await page.getByRole('button', { name: 'Add User' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('First name').fill('E2E Invalid');
    await dialog.getByLabel('Last name').fill('Input');
    await dialog.getByLabel('Email address').fill('not-an-email');
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(dialog.getByText('Enter a valid email address.')).toBeVisible();
  });

  test('closes the dialog without saving when cancelled', async ({ page }) => {
    const id = uniqueId();
    const fullName = `E2E Not Saved ${id}`;

    await page.getByRole('button', { name: 'Add User' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('First name').fill('E2E Not Saved');
    await dialog.getByLabel('Last name').fill(id);

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    await expect(rowFor(page, fullName)).toHaveCount(0);
  });
});

test.describe('Manage Users: edit and deactivate', () => {
  test('edits a user and keeps the changes after a reload', async ({ page }) => {
    const user = await createUser();
    const newName = `E2E Renamed ${uniqueId()}`;
    const [firstName, ...lastNameParts] = newName.split(' ');

    await openManageUsers(page);
    await page.getByRole('button', { name: `Edit ${user.fullName}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Edit user' })).toBeVisible();

    // The email identifies the account, so it cannot be changed.
    await expect(dialog.getByLabel('Email address')).toBeDisabled();

    await dialog.getByLabel('First name').fill(firstName);
    await dialog.getByLabel('Last name').fill(lastNameParts.join(' '));
    await dialog.getByLabel('Annual vacation quota').fill('25');
    await dialog.getByLabel('Number of children').fill('2');
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    await expect(page.getByText('User changes saved.')).toBeVisible();
    await expect(dialog).not.toBeVisible();

    await page.reload();

    const row = rowFor(page, user.email);
    await expect(row).toContainText(newName);
    await expect(row).toContainText('25 days');
    await expect(row.getByRole('cell').nth(4)).toHaveText('2');
  });

  test('deactivates a user, who can then no longer sign in', async ({ page }) => {
    const user = await createUser();

    await openManageUsers(page);

    page.once('dialog', async (confirm) => {
      expect(confirm.message()).toBe(`Deactivate ${user.fullName}?`);
      await confirm.accept();
    });
    await page.getByRole('button', { name: `Deactivate ${user.fullName}` }).click();

    await expect(page.getByText(`${user.fullName} has been deactivated.`)).toBeVisible();

    // Inactive users are hidden until the filter is switched on.
    await expect(rowFor(page, user.email)).toHaveCount(0);
    await page.getByLabel('Show inactive users').check();

    const row = rowFor(page, user.email);
    await expect(row).toContainText('Inactive');
    await expect(row.getByRole('button', { name: `Deactivate ${user.fullName}` })).toHaveCount(0);

    // The deactivated account is locked out.
    await signInAs(page, user.email, user.password);

    await expect(
      page.getByText('That email and password don’t match. Please try again.'),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('keeps the user active when the confirmation is dismissed', async ({ page }) => {
    const user = await createUser();

    await openManageUsers(page);

    page.once('dialog', (confirm) => confirm.dismiss());
    await page.getByRole('button', { name: `Deactivate ${user.fullName}` }).click();

    const row = rowFor(page, user.email);
    await expect(row).toContainText('Active');
    await expect(page.getByText(`${user.fullName} has been deactivated.`)).toHaveCount(0);
  });
});
