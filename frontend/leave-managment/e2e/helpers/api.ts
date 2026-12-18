import { expect, request, type APIRequestContext } from '@playwright/test';
import { USERS, type UserKey } from './auth';

export const API_URL = 'http://localhost:3000';
export const FRONTEND_ORIGIN = 'http://localhost:4200';

/**
 * Logs in directly against the backend (no browser) and returns a request
 * context that keeps the session cookie. Use it to prepare or reset data
 * before a test, so the test does not depend on what an earlier run left behind.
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

  const response = await api.patch('/notifications/email-settings', {
    data: { emailEnabled: enabled },
  });
  expect(response.ok(), 'Could not update the company email setting').toBeTruthy();

  await api.dispose();
}

/** A user's own "email me about leave updates" preference. */
export async function setUserEmailPreference(user: UserKey, enabled: boolean): Promise<void> {
  const api = await apiLoginAs(user);

  const response = await api.patch('/notifications/my-preferences', {
    data: { emailEnabled: enabled },
  });
  expect(response.ok(), `Could not update the email preference for ${user}`).toBeTruthy();

  await api.dispose();
}
