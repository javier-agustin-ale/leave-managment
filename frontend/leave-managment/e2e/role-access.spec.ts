import { expect, test } from '@playwright/test';
import { loginAs, type UserKey } from './helpers/auth';

// Every item that can appear in the sidebar, in the order the app renders them.
const ALL_NAV_LINKS = [
  'Notification Preferences',
  'My Space',
  'Team Approvals',
  'Company Availability',
  'Company Analytics',
  'Manage Users',
  'Integrations & Config',
  'Leader Approvals',
];

// What each role is supposed to see in the sidebar.
const VISIBLE_LINKS: Record<UserKey, string[]> = {
  employee: ['Notification Preferences', 'My Space'],
  leader: ['Notification Preferences', 'My Space', 'Team Approvals'],
  admin: [
    'Notification Preferences',
    'Company Availability',
    'Company Analytics',
    'Manage Users',
    'Integrations & Config',
    'Leader Approvals',
  ],
};

test.describe('Sidebar navigation by role', () => {
  for (const role of Object.keys(VISIBLE_LINKS) as UserKey[]) {
    test(`${role} only sees the links for their role`, async ({ page }) => {
      await loginAs(page, role);

      const nav = page.getByRole('navigation', { name: 'Workspace' });

      for (const label of ALL_NAV_LINKS) {
        const link = nav.getByRole('link', { name: label });

        if (VISIBLE_LINKS[role].includes(label)) {
          await expect(link).toBeVisible();
        } else {
          await expect(link).toHaveCount(0);
        }
      }
    });
  }

  test('shows the signed-in user and their role in the header', async ({ page }) => {
    await loginAs(page, 'admin');

    const header = page.getByRole('banner');

    await expect(header.getByText('System Administrator')).toBeVisible();
    await expect(header.getByText('Administrator', { exact: true })).toBeVisible();
  });
});

test.describe('Route protection by role', () => {
  test('employee is redirected away from admin pages', async ({ page }) => {
    await loginAs(page, 'employee');

    await page.goto('/admin/users');

    await expect(page).toHaveURL(/\/my-space$/);
    await expect(page.getByRole('heading', { name: 'My Space' })).toBeVisible();
  });

  test('employee is redirected away from Team Approvals', async ({ page }) => {
    await loginAs(page, 'employee');

    await page.goto('/team-approvals');

    await expect(page).toHaveURL(/\/my-space$/);
  });

  test('team leader is redirected away from admin pages', async ({ page }) => {
    await loginAs(page, 'leader');

    await page.goto('/admin/availability');

    await expect(page).toHaveURL(/\/my-space$/);
  });

  test('administrator is redirected away from My Space and Team Approvals', async ({ page }) => {
    await loginAs(page, 'admin');

    await page.goto('/my-space');
    await expect(page).toHaveURL(/\/admin\/availability$/);

    await page.goto('/team-approvals');
    await expect(page).toHaveURL(/\/admin\/availability$/);
  });

  test('administrator landing page is Company Availability', async ({ page }) => {
    await loginAs(page, 'admin');

    await expect(page.getByRole('heading', { name: 'Company Availability' })).toBeVisible();
  });
});

test.describe('Sign out', () => {
  test('returns to the login page and ends the session', async ({ page }) => {
    await loginAs(page, 'employee');

    await page.getByRole('button', { name: 'Sign out' }).click();

    await expect(page).toHaveURL(/\/login$/);

    // The session cookie is gone, so private pages must stay locked.
    await page.goto('/my-space');

    await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
  });
});
