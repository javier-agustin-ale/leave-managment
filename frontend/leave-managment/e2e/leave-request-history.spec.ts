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

const PERMANENT_TEST_PASSWORD = 'NewEmployee123!';

async function apiLoginAsTestUser(testUser: TestUser): Promise<APIRequestContext> {
  const api = await request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { Origin: FRONTEND_ORIGIN },
  });

  const response = await api.post('/auth/login', {
    data: { email: testUser.email, password: testUser.password },
  });

  expect(
    response.ok(),
    `API login failed for ${testUser.email}: HTTP ${response.status()} ${await response.text()}`,
  ).toBeTruthy();

  return api;
}

/**
 * Changes the temporary password through the API before using the account
 * for test setup. This is required because newly created accounts cannot
 * access protected endpoints until their first password change is complete.
 */
async function changeTestUserPassword(testUser: TestUser): Promise<TestUser> {
  const api = await apiLoginAsTestUser(testUser);

  try {
    const response = await api.post('/auth/change-password', {
      data: {
        currentPassword: testUser.password,
        newPassword: PERMANENT_TEST_PASSWORD,
      },
    });

    expect(
      response.ok(),
      `Could not change temporary password for ${testUser.email}: HTTP ${response.status()} ${await response.text()}`,
    ).toBeTruthy();

    return {
      ...testUser,
      password: PERMANENT_TEST_PASSWORD,
    };
  } finally {
    await api.dispose();
  }
}

/** Creates a one-day sick-leave request for a freshly created test user. */
async function createOwnLeaveRequest(
  testUser: TestUser,
  reason: string,
): Promise<ApiLeaveRequest & { day: string }> {
  const api = await apiLoginAsTestUser(testUser);

  try {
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
        return { ...created, day };
      }

      const body = await response.text();

      if (response.status() === 400 && body.includes('at least one working day')) {
        continue;
      }

      throw new Error(`Could not create a leave request: HTTP ${response.status()} ${body}`);
    }

    throw new Error('Could not find a free working day for a new leave request');
  } finally {
    await api.dispose();
  }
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
    let user = await createUser();
    user = await changeTestUserPassword(user);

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
    let user = await createUser();
    user = await changeTestUserPassword(user);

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
    let user = await createUser();
    user = await changeTestUserPassword(user);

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
