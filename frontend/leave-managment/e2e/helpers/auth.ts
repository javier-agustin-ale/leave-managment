import { expect, type Page } from '@playwright/test';

/**
 * Demo accounts created by `backend/prisma/seed.ts`.
 * `landingUrl` is where the app sends each role right after signing in.
 */
export const USERS = {
  employee: {
    email: 'employee1@company.com',
    password: 'Employee123!',
    landingUrl: /\/my-space$/,
  },
  leader: {
    email: 'leader@company.com',
    password: 'Leader123!',
    landingUrl: /\/my-space$/,
  },
  admin: {
    email: 'admin@company.com',
    password: 'Admin123!',
    // Login always goes to /my-space; roleGuard then redirects admins here.
    landingUrl: /\/admin\/availability$/,
  },
} as const;

export type UserKey = keyof typeof USERS;

/** Signs in through the real login form and waits for the landing page. */
export async function loginAs(page: Page, user: UserKey): Promise<void> {
  const { email, password, landingUrl } = USERS[user];

  await page.goto('/login');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(landingUrl);
}
