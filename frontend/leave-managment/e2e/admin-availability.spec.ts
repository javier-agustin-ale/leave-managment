import { expect, test, type Page } from '@playwright/test';
import { createLeaveRequest, reviewAsLeader } from './helpers/api';
import { loginAs } from './helpers/auth';

// The page opens on the current month, so the browser clock is pinned to Monday 15 February 2027.
// Nothing in the database has leave in February 2027, while the other specs create their leave
// from 1 March 2027 onwards, so "today" is always empty and March is the month with data.
const FIXED_NOW = new Date('2027-02-15T12:00:00.000Z');

// A mocked response must carry CORS headers, because the page (port 4200) calls the API (port 3000).
const CORS_HEADERS = {
  'access-control-allow-origin': 'http://localhost:4200',
  'access-control-allow-credentials': 'true',
};

// Public holidays come from an external service (Nager.Date). The page tests use fixed
// holidays instead, so they pass without internet and never depend on someone else's data.
const HOLIDAYS_2027 = [
  { date: '2027-03-26', name: 'Good Friday', localName: 'Karfreitag' },
  { date: '2027-03-29', name: 'Easter Monday', localName: 'Ostermontag' },
];

async function openAvailability(page: Page) {
  await loginAs(page, 'admin');
  await page.clock.setFixedTime(FIXED_NOW);

  await page.route(/\/holidays\?year=\d+/, async (route) => {
    const year = new URL(route.request().url()).searchParams.get('year');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: CORS_HEADERS,
      body: JSON.stringify(year === '2027' ? HOLIDAYS_2027 : []),
    });
  });

  // Reload so the app starts again under the pinned clock.
  await page.goto('/admin/availability');

  await expect(page.getByRole('heading', { name: 'Company Availability' })).toBeVisible();
  await expect(page.getByLabel('Company availability calendar')).toBeVisible();
}

async function goToMarch(page: Page) {
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByText('March 2027', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Company availability calendar')).toBeVisible();
}

function rowFor(page: Page, text: string) {
  return page.getByRole('row').filter({ hasText: text });
}

/** The accessible label of the bar the calendar draws for a one-day sick leave on `day`. */
function leaveBarLabel(day: string) {
  const date = new Date(`${day}T00:00:00Z`);
  const start = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const end = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return `Sick leave, ${start} – ${end}, 1 working day`;
}

/** Creates a request for Employee One and gets it approved by the team leader. */
async function createApprovedLeave(reason: string) {
  const leave = await createLeaveRequest('employee', reason);
  test.skip(
    !leave.day.startsWith('2027-03'),
    'No free day left in March 2027. Restart the e2e database.',
  );
  await reviewAsLeader(leave.id, 'APPROVED');

  return leave;
}

test.describe('Company Availability', () => {
  test('shows the overview for today', async ({ page }) => {
    await openAvailability(page);

    const overview = page.getByLabel("Today's availability overview", { exact: true });

    await expect(overview.getByRole('heading', { name: 'Today’s overview' })).toBeVisible();
    await expect(overview).toContainText('Monday, February 15, 2027');

    // Nobody has leave on that day, so nobody is absent and everyone counts as available.
    await expect(overview).toContainText(/Absent Today\s*0/);
    await expect(
      page.getByRole('progressbar', { name: 'Employee availability today' }),
    ).toHaveAttribute('aria-valuenow', '100');
  });

  test('shows the current month with one column per day', async ({ page }) => {
    await openAvailability(page);

    await expect(page.getByText('February 2027', { exact: true })).toBeVisible();
    await expect(page.locator('[data-calendar-date]')).toHaveCount(28);
    await expect(page.locator('[data-calendar-date="2027-02-15"]')).toBeVisible();
  });

  test('moves between months and back to today', async ({ page }) => {
    await openAvailability(page);

    await page.getByRole('button', { name: 'Next month' }).click();
    await expect(page.getByText('March 2027', { exact: true })).toBeVisible();
    await expect(page.locator('[data-calendar-date]')).toHaveCount(31);

    await page.getByRole('button', { name: 'Previous month' }).click();
    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.getByText('January 2027', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Today', exact: true }).click();
    await expect(page.getByText('February 2027', { exact: true })).toBeVisible();
  });

  test('marks public holidays in the calendar header', async ({ page }) => {
    await openAvailability(page);
    await goToMarch(page);

    await expect(page.locator('[data-calendar-date="2027-03-26"]')).toHaveAttribute(
      'aria-label',
      'Fri, 2027-03-26, public holiday: Good Friday',
    );
    await expect(page.locator('[data-calendar-date="2027-03-25"]')).toHaveAttribute(
      'aria-label',
      'Thu, 2027-03-25',
    );
  });

  test('lists the employees with their role and team leader', async ({ page }) => {
    await openAvailability(page);

    await expect(rowFor(page, 'Employee One')).toContainText('Employee · Team Leader');
    await expect(rowFor(page, 'Employee Two')).toContainText('Employee · Team Leader');
    await expect(rowFor(page, 'Team Leader · No team leader')).toBeVisible();
    await expect(rowFor(page, 'System Administrator')).toContainText(
      'Administrator · No team leader',
    );

    await expect(page.getByLabel('Availability summary')).toContainText('Total Active Staff');
  });

  test('shows approved leave as a bar, and leaves pending requests out', async ({ page }) => {
    const approved = await createApprovedLeave('E2E: availability approved');
    const pending = await createLeaveRequest('employee', 'E2E: availability pending');

    await openAvailability(page);
    await goToMarch(page);

    const employee = rowFor(page, 'Employee One');
    await expect(
      employee.getByLabel(leaveBarLabel(approved.day), { exact: true }).first(),
    ).toBeVisible();

    // Only approved leave counts as time away.
    await expect(employee.getByLabel(leaveBarLabel(pending.day), { exact: true })).toHaveCount(0);

    // The same person has no leave in February, so the bar belongs to March only.
    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.getByText('February 2027', { exact: true })).toBeVisible();
    await expect(page.getByLabel(leaveBarLabel(approved.day), { exact: true })).toHaveCount(0);
  });

  test('filters by presence status', async ({ page }) => {
    await createApprovedLeave('E2E: availability status filter');

    await openAvailability(page);
    await goToMarch(page);

    const group = page.getByRole('group', { name: 'Presence status' });

    await group.getByRole('button', { name: 'Absent' }).click();
    await expect(group.getByRole('button', { name: 'Absent' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(rowFor(page, 'Employee One')).toBeVisible();
    await expect(rowFor(page, 'Employee Two')).toHaveCount(0);

    await group.getByRole('button', { name: 'Present' }).click();
    await expect(group.getByRole('button', { name: 'Present' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(rowFor(page, 'Employee Two')).toBeVisible();
    await expect(rowFor(page, 'Employee One')).toHaveCount(0);

    await group.getByRole('button', { name: 'All' }).click();
    await expect(rowFor(page, 'Employee One')).toBeVisible();
    await expect(rowFor(page, 'Employee Two')).toBeVisible();
  });

  test('filters by team leader', async ({ page }) => {
    await openAvailability(page);

    await page.getByLabel('Team Leader', { exact: true }).selectOption({ label: 'Team Leader' });

    // The two seeded employees report to the team leader. The leader and the administrator do not.
    await expect(rowFor(page, 'Employee One')).toBeVisible();
    await expect(rowFor(page, 'Employee Two')).toBeVisible();
    await expect(rowFor(page, 'System Administrator')).toHaveCount(0);
    await expect(rowFor(page, 'Team Leader · No team leader')).toHaveCount(0);
  });

  test('searches employees by name', async ({ page }) => {
    await openAvailability(page);

    await page.getByLabel('Search employees').fill('employee two');

    await expect(rowFor(page, 'Employee Two')).toBeVisible();
    await expect(rowFor(page, 'Employee One')).toHaveCount(0);

    await page.getByLabel('Search employees').fill('nobody-has-this-name');

    await expect(
      page.getByRole('heading', { name: 'No employees match these filters' }),
    ).toBeVisible();
  });

  test('resets the month and all filters', async ({ page }) => {
    await openAvailability(page);
    await goToMarch(page);

    await page.getByLabel('Search employees').fill('employee');
    await page
      .getByRole('group', { name: 'Presence status' })
      .getByRole('button', { name: 'Absent' })
      .click();

    await page.getByRole('button', { name: 'Reset Filters' }).click();

    await expect(page.getByText('February 2027', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Search employees')).toHaveValue('');
    await expect(
      page.getByRole('group', { name: 'Presence status' }).getByRole('button', { name: 'All' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('shows an error and recovers when the calendar cannot be loaded', async ({ page }) => {
    await openAvailability(page);

    // Only the month request fails (it starts on the 1st). The "today" request keeps working.
    let failing = true;
    await page.route(/\/users\/availability\?/, async (route) => {
      if (failing && route.request().url().includes('startDate=2027-02-01')) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          headers: CORS_HEADERS,
          body: JSON.stringify({ message: 'Availability is temporarily unavailable' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.reload();

    await expect(
      page.getByRole('alert').filter({ hasText: 'Availability is temporarily unavailable' }),
    ).toBeVisible();
    await expect(page.getByLabel('Company availability calendar')).toHaveCount(0);

    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();

    await expect(page.getByLabel('Company availability calendar')).toBeVisible();
  });
});
