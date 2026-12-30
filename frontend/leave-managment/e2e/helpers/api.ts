import { expect, request, type APIRequestContext } from '@playwright/test';
import { USERS, type UserKey } from './auth';

export const API_URL = 'http://localhost:3000';
export const FRONTEND_ORIGIN = 'http://localhost:4200';

/**
 * Logs in directly against the backend (no browser) and returns a request
 * context that keeps the session cookie.
 */
export async function apiLoginAs(user: UserKey): Promise<APIRequestContext> {
  const { email, password } = USERS[user];
  const api = await request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { Origin: FRONTEND_ORIGIN },
  });

  const response = await api.post('/auth/login', { data: { email, password } });
  expect(
    response.ok(),
    `API login failed for ${user} (${email}): HTTP ${response.status()} ${await response.text()}`,
  ).toBeTruthy();

  return api;
}

/** Company-wide switch an administrator controls in Integrations & Config. */
export async function setCompanyEmailEnabled(enabled: boolean): Promise<void> {
  const api = await apiLoginAs('admin');

  try {
    const response = await api.patch('/notifications/email-settings', {
      data: { emailEnabled: enabled },
    });
    expect(response.ok(), 'Could not update the company email setting').toBeTruthy();
  } finally {
    await api.dispose();
  }
}

/** A user's own "email me about leave updates" preference. */
export async function setUserEmailPreference(user: UserKey, enabled: boolean): Promise<void> {
  const api = await apiLoginAs(user);

  try {
    const response = await api.patch('/notifications/my-preferences', {
      data: { emailEnabled: enabled },
    });
    expect(response.ok(), `Could not update the email preference for ${user}`).toBeTruthy();
  } finally {
    await api.dispose();
  }
}

// ---------------------------------------------------------------------------
// Leave requests
// ---------------------------------------------------------------------------

export interface ApiLeaveRequest {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reason: string | null;
  reviewerComment: string | null;
  startDate: string;
  endDate: string;
}

/** Days (YYYY-MM-DD) that already belong to a pending or approved request. */
function takenDays(requests: ApiLeaveRequest[]): Set<string> {
  const taken = new Set<string>();

  for (const leaveRequest of requests) {
    if (leaveRequest.status !== 'PENDING' && leaveRequest.status !== 'APPROVED') {
      continue;
    }

    const last = new Date(`${leaveRequest.endDate.slice(0, 10)}T00:00:00Z`);

    for (
      const day = new Date(`${leaveRequest.startDate.slice(0, 10)}T00:00:00Z`);
      day <= last;
      day.setUTCDate(day.getUTCDate() + 1)
    ) {
      taken.add(day.toISOString().slice(0, 10));
    }
  }

  return taken;
}

/**
 * Creates a one-day sick-leave request (sick leave does not use up vacation days).
 *
 * The backend refuses overlapping pending/approved requests for the same user, and approved
 * requests stay in the database. The helper first reads existing requests, then checks each
 * candidate with the backend. If another test worker creates a request for the same date
 * between the initial read and this POST, the overlap response is treated as a rejected
 * candidate and the helper continues searching.
 */
export async function createLeaveRequest(
  user: UserKey,
  reason: string,
): Promise<ApiLeaveRequest & { day: string }> {
  const api = await apiLoginAs(user);

  try {
    const existing = await api.get('/leave-requests/my-requests');
    expect(existing.ok(), 'Could not read my-requests').toBeTruthy();

    const taken = takenDays((await existing.json()) as ApiLeaveRequest[]);
    const candidate = new Date(Date.UTC(2027, 2, 1));

    for (let attempt = 0; attempt < 365; attempt += 1) {
      const day = candidate.toISOString().slice(0, 10);
      const weekday = candidate.getUTCDay();
      candidate.setUTCDate(candidate.getUTCDate() + 1);

      if (weekday === 0 || weekday === 6 || taken.has(day)) {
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

      // The date may be a public holiday or may have been taken by another test worker.
      // In either case, try the next weekday.
      if (
        response.status() === 400 &&
        (body.includes('at least one working day') ||
          body.includes('overlaps an existing pending or approved request'))
      ) {
        taken.add(day);
        continue;
      }

      throw new Error(`Could not create a leave request: HTTP ${response.status()} ${body}`);
    }

    throw new Error('Could not find a free working day for a new leave request');
  } finally {
    await api.dispose();
  }
}

/** Reads the request history of a user, straight from the backend. */
export async function getMyRequests(user: UserKey): Promise<ApiLeaveRequest[]> {
  const api = await apiLoginAs(user);

  try {
    const response = await api.get('/leave-requests/my-requests');
    expect(response.ok(), 'Could not read my-requests').toBeTruthy();

    return (await response.json()) as ApiLeaveRequest[];
  } finally {
    await api.dispose();
  }
}

/** Team leader decision, the same call the Approve / Reject dialog makes. */
export async function reviewAsLeader(
  requestId: string,
  status: 'APPROVED' | 'REJECTED',
  reviewerComment?: string,
): Promise<void> {
  const api = await apiLoginAs('leader');

  try {
    const response = await api.patch(`/leave-requests/${requestId}/review`, {
      data: { status, ...(reviewerComment ? { reviewerComment } : {}) },
    });

    expect(response.ok(), `Could not review request ${requestId}`).toBeTruthy();
  } finally {
    await api.dispose();
  }
}

/** Empties the team leader's inbox by rejecting everything that is still pending. */
export async function clearPendingTeamRequests(): Promise<void> {
  const api = await apiLoginAs('leader');

  try {
    const response = await api.get('/leave-requests/team-pending');
    expect(response.ok(), 'Could not read team-pending').toBeTruthy();

    const pending = (await response.json()) as ApiLeaveRequest[];

    for (const leaveRequest of pending) {
      const review = await api.patch(`/leave-requests/${leaveRequest.id}/review`, {
        data: { status: 'REJECTED' },
      });

      expect(review.ok(), `Could not clear request ${leaveRequest.id}`).toBeTruthy();
    }
  } finally {
    await api.dispose();
  }
}

// ---------------------------------------------------------------------------
// Users (administrator)
// ---------------------------------------------------------------------------

let uniqueCounter = 0;

/** A short id that is different for every call, in every test worker, on every run. */
export function uniqueId(): string {
  uniqueCounter += 1;
  return `${Date.now()}-${process.pid}-${uniqueCounter}`;
}

export interface TestUser {
  id: string;
  email: string;
  password: string;
  fullName: string;
}

/**
 * Creates a fresh account through the API, the way an administrator would.
 *
 * The backend now generates the temporary password from the user's name and returns
 * it once in the create-user response. The admin no longer supplies a password.
 */
export async function createUser(
  overrides: { fullName?: string; role?: 'EMPLOYEE' | 'TEAM_LEADER' | 'ADMINISTRATOR' } = {},
): Promise<TestUser> {
  const id = uniqueId();
  const user = {
    email: `e2e.${id}@company.com`,
    fullName: overrides.fullName ?? `E2E User ${id}`,
    role: overrides.role ?? 'EMPLOYEE',
  };

  const api = await apiLoginAs('admin');

  try {
    const response = await api.post('/users', { data: user });

    expect(
      response.ok(),
      `Could not create a user: HTTP ${response.status()} ${await response.text()}`,
    ).toBeTruthy();

    const created = (await response.json()) as {
      id: string;
      temporaryPassword: string;
    };

    expect(
      created.temporaryPassword,
      'The create-user response did not include a temporary password',
    ).toBeTruthy();

    return {
      id: created.id,
      email: user.email,
      password: created.temporaryPassword,
      fullName: user.fullName,
    };
  } finally {
    await api.dispose();
  }
}

// ---------------------------------------------------------------------------
// Integrations & Config (administrator)
// ---------------------------------------------------------------------------

/** Removes an existing Slack webhook so tests start with a clean configuration. */
export async function clearSlackIntegration(): Promise<void> {
  const api = await apiLoginAs('admin');

  try {
    const response = await api.get('/notifications/slack-integration');
    expect(response.ok(), 'Could not read Slack integration settings').toBeTruthy();

    const configuration = (await response.json()) as { webhookConfigured: boolean };

    if (configuration.webhookConfigured) {
      const removal = await api.delete('/notifications/slack-integration');
      expect(removal.ok(), 'Could not remove the Slack integration').toBeTruthy();
    }
  } finally {
    await api.dispose();
  }
}
