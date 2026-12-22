import { expect, test, type Page } from '@playwright/test';
import {
  clearPendingTeamRequests,
  createLeaveRequest,
  getMyRequests,
  reviewAsLeader,
} from './helpers/api';
import { loginAs } from './helpers/auth';

// The tests share one leader inbox and one employee, so they run one after another.
test.describe.configure({ mode: 'serial' });

// Dates are shown in the browser's time zone; pin it so "Mar 1, 2027" is the same everywhere.
test.use({ timezoneId: 'UTC' });

test.describe('Team Approvals', () => {
  test.beforeEach(async () => {
    // Every test starts with an empty inbox, so the only request on screen is the one it creates.
    await clearPendingTeamRequests();
  });

  async function openTeamApprovals(page: Page) {
    await loginAs(page, 'leader');
    await page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: 'Team Approvals' })
      .click();

    await expect(page).toHaveURL(/\/team-approvals$/);
    await expect(page.getByRole('heading', { name: 'Team Approvals' })).toBeVisible();
  }

  test('shows an empty state when there is nothing to review', async ({ page }) => {
    await openTeamApprovals(page);

    await expect(page.getByRole('heading', { name: 'All caught up!' })).toBeVisible();
    await expect(page.getByLabel('Team approval summary')).toContainText('0');
  });

  test('lists a pending request from a direct report', async ({ page }) => {
    const { day } = await createLeaveRequest('employee', 'E2E: show request details');
    await openTeamApprovals(page);

    // The day depends on what is already taken in the database, so build the expected label from it.
    const dayLabel = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });

    const card = page.getByRole('article').filter({ hasText: 'E2E: show request details' });

    await expect(card.getByRole('heading', { name: 'Employee One' })).toBeVisible();
    await expect(card.getByText('employee1@company.com')).toBeVisible();
    await expect(card.getByText('Sick Leave')).toBeVisible();
    await expect(card.getByText(`${dayLabel} – ${dayLabel}`)).toBeVisible();
    await expect(card.getByText('1 working day')).toBeVisible();

    // The summary card and the sidebar badge both show the pending count.
    await expect(page.getByLabel('Team approval summary')).toContainText('1');
    await expect(page.getByLabel('1 pending team requests')).toBeVisible();
  });

  test('approves a request with a note for the employee', async ({ page }) => {
    await createLeaveRequest('employee', 'E2E: approve flow');
    await openTeamApprovals(page);

    await page.getByRole('button', { name: 'Approve request from Employee One' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Approve request' })).toBeVisible();

    await dialog.getByLabel('Note for the employee').fill('Enjoy your day off');
    await dialog.getByRole('button', { name: 'Confirm approval' }).click();

    // Screen: confirmation, dialog closed, request gone from the inbox.
    await expect(page.getByText('Request approved')).toBeVisible();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { name: 'All caught up!' })).toBeVisible();

    // Backend: the employee really sees the decision and the note.
    const saved = (await getMyRequests('employee')).find((r) => r.reason === 'E2E: approve flow');
    expect(saved?.status).toBe('APPROVED');
    expect(saved?.reviewerComment).toBe('Enjoy your day off');
  });

  test('rejects a request with a note for the employee', async ({ page }) => {
    await createLeaveRequest('employee', 'E2E: reject flow');
    await openTeamApprovals(page);

    await page.getByRole('button', { name: 'Reject request from Employee One' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Reject request' })).toBeVisible();

    await dialog.getByLabel('Note for the employee').fill('We are short on staff that day');
    await dialog.getByRole('button', { name: 'Confirm rejection' }).click();

    await expect(page.getByText('Request rejected')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'All caught up!' })).toBeVisible();

    const saved = (await getMyRequests('employee')).find((r) => r.reason === 'E2E: reject flow');
    expect(saved?.status).toBe('REJECTED');
    expect(saved?.reviewerComment).toBe('We are short on staff that day');
  });

  test('leaves the request pending when the dialog is cancelled', async ({ page }) => {
    await createLeaveRequest('employee', 'E2E: cancel dialog');
    await openTeamApprovals(page);

    await page.getByRole('button', { name: 'Approve request from Employee One' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).not.toBeVisible();

    // Escape closes it too.
    await page.getByRole('button', { name: 'Reject request from Employee One' }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    await expect(page.getByRole('article').filter({ hasText: 'E2E: cancel dialog' })).toBeVisible();

    const saved = (await getMyRequests('employee')).find((r) => r.reason === 'E2E: cancel dialog');
    expect(saved?.status).toBe('PENDING');
  });

  test('shows the server error when the request was already reviewed elsewhere', async ({
    page,
  }) => {
    const request = await createLeaveRequest('employee', 'E2E: already reviewed');
    await openTeamApprovals(page);

    // The request is still on screen, but someone else decides it first.
    await reviewAsLeader(request.id, 'REJECTED');

    await page.getByRole('button', { name: 'Approve request from Employee One' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Confirm approval' }).click();

    await expect(dialog.getByRole('alert')).toHaveText(
      'Only pending leave requests can be reviewed',
    );
    // The dialog stays open so the leader can read the message and cancel.
    await expect(dialog).toBeVisible();
  });

  test('refreshes the list to show a request created after the page loaded', async ({ page }) => {
    await openTeamApprovals(page);
    await expect(page.getByRole('heading', { name: 'All caught up!' })).toBeVisible();

    await createLeaveRequest('employee', 'E2E: appears after refresh');

    await page.getByRole('button', { name: 'Refresh' }).click();

    await expect(
      page.getByRole('article').filter({ hasText: 'E2E: appears after refresh' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'All caught up!' })).not.toBeVisible();
  });
});
