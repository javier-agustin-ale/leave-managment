import { expect, test, type Page } from '@playwright/test';
import { apiLoginAs, createLeaveRequest, getMyRequests } from './helpers/api';
import { loginAs } from './helpers/auth';

// The tests share one administrator inbox, so they run one after another.
test.describe.configure({ mode: 'serial' });

// Dates are shown in the browser's time zone; pin it for consistent date labels.
test.use({ timezoneId: 'UTC' });

/** Opens the administrator's Leader Approvals page. */
async function openLeaderApprovals(page: Page) {
  await loginAs(page, 'admin');

  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Leader Approvals' })
    .click();

  await expect(page).toHaveURL(/\/admin\/leader-approvals$/);
  await expect(page.getByRole('heading', { name: 'Leader Approvals' })).toBeVisible();
}

/**
 * Empties the administrator's inbox by rejecting everything
 * that is still pending from top-level team leaders.
 */
async function clearPendingLeaderRequests(): Promise<void> {
  const api = await apiLoginAs('admin');

  try {
    const response = await api.get('/leave-requests/admin-pending');

    expect(response.ok(), 'Could not read admin-pending').toBeTruthy();

    const pending = (await response.json()) as Array<{ id: string }>;

    for (const request of pending) {
      const review = await api.patch(`/leave-requests/${request.id}/admin-review`, {
        data: { status: 'REJECTED' },
      });

      expect(review.ok(), `Could not clear leader request ${request.id}`).toBeTruthy();
    }
  } finally {
    await api.dispose();
  }
}

/** Administrator decision, using the same endpoint as the Approve / Reject dialog. */
async function reviewAsAdmin(
  requestId: string,
  status: 'APPROVED' | 'REJECTED',
  reviewerComment?: string,
): Promise<void> {
  const api = await apiLoginAs('admin');

  try {
    const response = await api.patch(`/leave-requests/${requestId}/admin-review`, {
      data: {
        status,
        ...(reviewerComment ? { reviewerComment } : {}),
      },
    });

    expect(
      response.ok(),
      `Could not review leader request ${requestId}: ${await response.text()}`,
    ).toBeTruthy();
  } finally {
    await api.dispose();
  }
}

test.describe('Leader Approvals', () => {
  test.beforeEach(async () => {
    // Every test starts with an empty administrator inbox.
    await clearPendingLeaderRequests();
  });

  test('shows an empty state when there are no pending leader requests', async ({ page }) => {
    await openLeaderApprovals(page);

    await expect(page.getByRole('heading', { name: 'All caught up!' })).toBeVisible();

    await expect(page.getByLabel('No pending requests')).toBeVisible();

    await expect(page.getByLabel('Leader approval summary')).toContainText('0');
  });

  test('lists pending requests from top-level team leaders only', async ({ page }) => {
    // A top-level team leader submits a request.
    const { day } = await createLeaveRequest('leader', 'E2E: leader approval details');

    // An employee also submits a request, but this should not appear
    // in the administrator's inbox.
    await createLeaveRequest('employee', 'E2E: employee request excluded');

    await openLeaderApprovals(page);

    // Build the expected date using UTC to avoid timezone differences.
    const dayLabel = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });

    const card = page.getByRole('article').filter({ hasText: 'E2E: leader approval details' });

    await expect(card).toBeVisible();

    await expect(card.getByRole('heading', { name: 'Team Leader' })).toBeVisible();

    await expect(card.getByText('leader@company.com')).toBeVisible();

    await expect(card.getByText('Sick Leave')).toBeVisible();

    await expect(card.getByText(`${dayLabel} – ${dayLabel}`)).toBeVisible();

    await expect(card.getByText('1 working day')).toBeVisible();

    // The employee request must not appear in the administrator's inbox.
    await expect(
      page.getByRole('article').filter({
        hasText: 'E2E: employee request excluded',
      }),
    ).toHaveCount(0);

    // The summary and sidebar badge show the pending leader request count.
    await expect(page.getByLabel('Leader approval summary')).toContainText('1');

    await expect(page.getByLabel('1 pending leader requests')).toBeVisible();
  });

  test('approves a leader request with a note', async ({ page }) => {
    await createLeaveRequest('leader', 'E2E: approve leader request');

    await openLeaderApprovals(page);

    await page.getByRole('button', { name: 'Approve request from Team Leader' }).click();

    const dialog = page.getByRole('dialog');

    await expect(dialog.getByRole('heading', { name: 'Approve request' })).toBeVisible();

    await expect(dialog).toContainText('Team Leader');

    await dialog.getByLabel('Note for the employee').fill('Approved by the administrator');

    await dialog.getByRole('button', { name: 'Confirm approval' }).click();

    // Screen: confirmation, dialog closed, request removed from inbox.
    await expect(page.getByRole('status')).toContainText('Request approved');

    await expect(dialog).not.toBeVisible();

    await expect(page.getByRole('heading', { name: 'All caught up!' })).toBeVisible();

    // Backend: verify that the leader's request was actually approved.
    const saved = (await getMyRequests('leader')).find(
      (request) => request.reason === 'E2E: approve leader request',
    );

    expect(saved?.status).toBe('APPROVED');

    expect(saved?.reviewerComment).toBe('Approved by the administrator');
  });

  test('rejects a leader request with a note', async ({ page }) => {
    await createLeaveRequest('leader', 'E2E: reject leader request');

    await openLeaderApprovals(page);

    await page.getByRole('button', { name: 'Reject request from Team Leader' }).click();

    const dialog = page.getByRole('dialog');

    await expect(dialog.getByRole('heading', { name: 'Reject request' })).toBeVisible();

    await dialog
      .getByLabel('Note for the employee')
      .fill('The request cannot be approved at this time');

    await dialog.getByRole('button', { name: 'Confirm rejection' }).click();

    await expect(page.getByRole('status')).toContainText('Request rejected');

    await expect(dialog).not.toBeVisible();

    await expect(page.getByRole('heading', { name: 'All caught up!' })).toBeVisible();

    // Backend: verify that the rejection and reviewer comment were persisted.
    const saved = (await getMyRequests('leader')).find(
      (request) => request.reason === 'E2E: reject leader request',
    );

    expect(saved?.status).toBe('REJECTED');

    expect(saved?.reviewerComment).toBe('The request cannot be approved at this time');
  });

  test('leaves the request pending when the review dialog is cancelled', async ({ page }) => {
    await createLeaveRequest('leader', 'E2E: cancel leader review');

    await openLeaderApprovals(page);

    await page.getByRole('button', { name: 'Approve request from Team Leader' }).click();

    const dialog = page.getByRole('dialog');

    await expect(dialog).toBeVisible();

    // Cancel should close the dialog without reviewing the request.
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await expect(dialog).not.toBeVisible();

    // Escape should also close the dialog.
    await page.getByRole('button', { name: 'Reject request from Team Leader' }).click();

    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(dialog).not.toBeVisible();

    // The request must still be visible in the inbox.
    await expect(
      page.getByRole('article').filter({
        hasText: 'E2E: cancel leader review',
      }),
    ).toBeVisible();

    // Backend: the request must remain pending.
    const saved = (await getMyRequests('leader')).find(
      (request) => request.reason === 'E2E: cancel leader review',
    );

    expect(saved?.status).toBe('PENDING');
  });

  test('shows a server error when the request was already reviewed elsewhere', async ({ page }) => {
    const request = await createLeaveRequest('leader', 'E2E: already reviewed leader request');

    await openLeaderApprovals(page);

    // The request is still displayed, but another administrator action
    // reviews it before the current administrator submits their decision.
    await reviewAsAdmin(request.id, 'REJECTED');

    await page.getByRole('button', { name: 'Approve request from Team Leader' }).click();

    const dialog = page.getByRole('dialog');

    await dialog.getByRole('button', { name: 'Confirm approval' }).click();

    await expect(dialog.getByRole('alert')).toHaveText(
      'Only pending leave requests can be reviewed',
    );

    // The dialog stays open so the administrator can read the error.
    await expect(dialog).toBeVisible();

    // The request was rejected by the other administrator action.
    const saved = (await getMyRequests('leader')).find(
      (item) => item.reason === 'E2E: already reviewed leader request',
    );

    expect(saved?.status).toBe('REJECTED');
  });

  test('refreshes the inbox to show a request created after the page loaded', async ({ page }) => {
    await openLeaderApprovals(page);

    await expect(page.getByRole('heading', { name: 'All caught up!' })).toBeVisible();

    // A new request arrives after the administrator has opened the page.
    await createLeaveRequest('leader', 'E2E: leader request after refresh');

    await page.getByRole('button', { name: 'Refresh' }).click();

    await expect(
      page.getByRole('article').filter({
        hasText: 'E2E: leader request after refresh',
      }),
    ).toBeVisible();

    await expect(page.getByRole('heading', { name: 'All caught up!' })).not.toBeVisible();

    await expect(page.getByLabel('Leader approval summary')).toContainText('1');
  });
});
