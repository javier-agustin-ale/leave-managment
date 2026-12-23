import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  API_URL,
  FRONTEND_ORIGIN,
  createLeaveRequest,
  createUser,
  reviewAsLeader,
  type ApiLeaveRequest,
  type TestUser,
} from './helpers/api';
import { loginAs } from './helpers/auth';

async function apiLoginAsTestUser(testUser: TestUser): Promise<APIRequestContext> {
  const api = await request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { Origin: FRONTEND_ORIGIN },
  });

  const response = await api.post('/auth/login', {
    data: { email: testUser.email, password: testUser.password },
  });
  expect(response.ok(), `API login failed for ${testUser.email}`).toBeTruthy();

  return api;
}

/**
 * One-day sick-leave request for a freshly created user. Unlike `createLeaveRequest` in
 * helpers/api.ts, this does not need to check for already-taken days: a brand-new account
 * has no history, so the only thing that can reject a candidate day is a public holiday.
 */
async function createOwnLeaveRequest(
  testUser: TestUser,
  reason: string,
): Promise<ApiLeaveRequest & { day: string }> {
  const api = await apiLoginAsTestUser(testUser);
  const candidate = new Date(Date.UTC(2030, 0, 1));

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const day = candidate.toISOString().slice(0, 10);
    const weekday = candidate.getUTCDay();
    candidate.setUTCDate(candidate.getUTCDate() + 1);

    if (weekday === 0 || weekday === 6) {
      continue;
    }

    const response = await api.post('/leave-requests', {
      data: { type: 'SICK', startDate: day, endDate: day, reason },
    });

    if (response.ok()) {
      const created = (await response.json()) as ApiLeaveRequest;
      await api.dispose();
      return { ...created, day };
    }

    const body = await response.text();
    // A public holiday has no working day: try the next date. Anything else is a real failure.
    if (response.status() === 400 && body.includes('at least one working day')) {
      continue;
    }

    throw new Error(`Could not create a leave request: HTTP ${response.status()} ${body}`);
  }

  await api.dispose();
  throw new Error('Could not find a free working day for a new leave request');
}

/** Signs in through the real login form as an on-the-fly created test user. */
async function loginToUi(page: Page, testUser: TestUser): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Work email').fill(testUser.email);
  await page.getByLabel('Password').fill(testUser.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/my-space$/);
}

function formatDate(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

async function openRequestsTab(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Requests', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My leave requests' })).toBeVisible();
}

test.describe('Leave request history', () => {
  test('shows a newly submitted request with its type, dates, days, and status', async ({
    page,
  }) => {
    const user = await createUser();
    const { day } = await createOwnLeaveRequest(user, 'E2E: history row');

    await loginToUi(page, user);
    await openRequestsTab(page);

    const row = page.getByRole('row').filter({ hasText: 'E2E: history row' });
    await expect(row).toContainText('Sick Leave');
    await expect(row).toContainText(formatDate(day));
    await expect(row).toContainText('1 working day');
    await expect(row).toContainText('PENDING');
    await expect(row.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });

  test('cancels a pending request after confirming', async ({ page }) => {
    const user = await createUser();
    await createOwnLeaveRequest(user, 'E2E: cancel confirmed');

    await loginToUi(page, user);
    await openRequestsTab(page);

    const row = page.getByRole('row').filter({ hasText: 'E2E: cancel confirmed' });
    await row.getByRole('button', { name: 'Cancel' }).click();
    await row.getByRole('button', { name: 'Confirm' }).click();

    await expect(page.getByRole('status')).toContainText('Your leave request has been cancelled.');
    await expect(row).toContainText('CANCELLED');
    await expect(row.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  });

  test('keeps the request pending when cancellation is dismissed', async ({ page }) => {
    const user = await createUser();
    await createOwnLeaveRequest(user, 'E2E: cancel dismissed');

    await loginToUi(page, user);
    await openRequestsTab(page);

    const row = page.getByRole('row').filter({ hasText: 'E2E: cancel dismissed' });
    await row.getByRole('button', { name: 'Cancel' }).click();
    await row.getByRole('button', { name: 'Keep' }).click();

    await expect(row).toContainText('PENDING');
    await expect(row.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });

  test('does not offer a cancel action for an already-decided request', async ({ page }) => {
    const { id, day } = await createLeaveRequest('employee', 'E2E: history decided');
    await reviewAsLeader(id, 'APPROVED');

    await loginAs(page, 'employee');
    await openRequestsTab(page);

    const row = page.getByRole('row').filter({ hasText: 'E2E: history decided' });
    await expect(row).toContainText('APPROVED');
    await expect(row).toContainText(formatDate(day));
    await expect(row.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  });
});
