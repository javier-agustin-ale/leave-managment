import { expect, test, type Page } from '@playwright/test';
import {
  clearSlackIntegration,
  setCompanyEmailEnabled,
  setUserEmailPreference,
} from './helpers/api';
import { loginAs } from './helpers/auth';

test.describe('Integrations & Config', () => {
  test.describe.configure({ mode: 'serial' });

  async function openIntegrationsConfig(page: Page) {
    await loginAs(page, 'admin');

    await page.getByRole('link', { name: 'Integrations & Config' }).click();

    await expect(page).toHaveURL(/\/admin\/integrations$/);
    await expect(
      page.getByRole('heading', {
        name: 'Integrations & Configuration',
      }),
    ).toBeVisible();
  }

  async function saveSlackConfiguration(page: Page) {
    const slackSection = page.getByRole('region', { name: 'Slack' });

    await slackSection
      .getByLabel('Incoming webhook URL')
      .fill('https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX');

    await slackSection
      .getByLabel('Channel name (optional)', { exact: true })
      .fill('e2e-notifications');

    await slackSection.getByLabel('Enable Slack notifications').check();

    await slackSection.getByRole('button', { name: 'Save Slack settings' }).click();

    await expect(page.getByText('Slack integration settings saved.')).toBeVisible();
  }

  test.beforeEach(async () => {
    await setCompanyEmailEnabled(true);
    await setUserEmailPreference('employee', true);
    await clearSlackIntegration();
  });

  test.afterEach(async () => {
    await setCompanyEmailEnabled(true);
    await clearSlackIntegration();
  });

  test('shows the current company email notification setting', async ({ page }) => {
    await openIntegrationsConfig(page);

    const emailSection = page.getByRole('region', {
      name: 'Email notifications',
    });

    await expect(emailSection.getByLabel('Enable company email notifications')).toBeChecked();

    await expect(emailSection.getByText('Enabled')).toBeVisible();
  });

  test('allows the admin to disable company email notifications and persists the setting', async ({
    page,
  }) => {
    await openIntegrationsConfig(page);

    const emailSection = page.getByRole('region', {
      name: 'Email notifications',
    });

    await emailSection.getByLabel('Enable company email notifications').uncheck();

    await emailSection.getByRole('button', { name: 'Save email settings' }).click();

    await expect(page.getByText('Email notification settings saved.')).toBeVisible();

    await expect(emailSection.getByLabel('Enable company email notifications')).not.toBeChecked();

    await expect(emailSection.getByText('Disabled')).toBeVisible();

    await page.reload();

    const reloadedEmailSection = page.getByRole('region', {
      name: 'Email notifications',
    });

    await expect(
      reloadedEmailSection.getByLabel('Enable company email notifications'),
    ).not.toBeChecked();

    await expect(reloadedEmailSection.getByText('Disabled')).toBeVisible();
  });

  test('company email setting controls the employee notification preference', async ({ page }) => {
    await openIntegrationsConfig(page);

    const emailSection = page.getByRole('region', {
      name: 'Email notifications',
    });

    await emailSection.getByLabel('Enable company email notifications').uncheck();

    await emailSection.getByRole('button', { name: 'Save email settings' }).click();

    await expect(page.getByText('Email notification settings saved.')).toBeVisible();

    await page.getByRole('button', { name: /sign out|logout/i }).click();

    await expect(page).toHaveURL(/\/login$/);

    await loginAs(page, 'employee');

    await page.getByRole('link', { name: 'Notification Preferences' }).click();

    await expect(page).toHaveURL(/\/settings\/notifications$/);

    const emailPreference = page.getByLabel('Enable email notifications');

    await expect(emailPreference).toBeDisabled();

    await expect(
      page.getByText('Email notifications are currently disabled by your company administrator.'),
    ).toBeVisible();
  });

  test('shows Slack as not connected when no integration is configured', async ({ page }) => {
    await openIntegrationsConfig(page);

    const slackSection = page.getByRole('region', { name: 'Slack' });

    await expect(slackSection.getByText('Not connected')).toBeVisible();

    await expect(slackSection.getByLabel('Enable Slack notifications')).not.toBeChecked();
  });

  test('requires a webhook URL when Slack notifications are enabled', async ({ page }) => {
    await openIntegrationsConfig(page);

    const slackSection = page.getByRole('region', { name: 'Slack' });

    await slackSection.getByLabel('Enable Slack notifications').check();

    await expect(
      slackSection.getByText('Enter the webhook URL before enabling Slack.'),
    ).toBeVisible();

    await expect(slackSection.getByRole('button', { name: 'Save Slack settings' })).toBeDisabled();
  });

  test('rejects an invalid Slack webhook URL', async ({ page }) => {
    await openIntegrationsConfig(page);

    const slackSection = page.getByRole('region', { name: 'Slack' });

    await slackSection.getByLabel('Incoming webhook URL').fill('https://example.com/webhook');

    await slackSection.getByLabel('Enable Slack notifications').check();

    await expect(slackSection.getByText('Enter a valid Slack Incoming Webhook URL.')).toBeVisible();

    await expect(slackSection.getByRole('button', { name: 'Save Slack settings' })).toBeDisabled();
  });

  test('saves Slack configuration and persists it after reload', async ({ page }) => {
    await openIntegrationsConfig(page);

    await saveSlackConfiguration(page);

    const slackSection = page.getByRole('region', { name: 'Slack' });

    // The webhook is intentionally not displayed again after saving.
    await expect(slackSection.getByLabel('Incoming webhook URL')).toHaveValue('');

    await expect(slackSection.getByText('Configured channel: #e2e-notifications')).toBeVisible();

    await expect(slackSection.getByLabel('Enable Slack notifications')).toBeChecked();

    await page.reload();

    const reloadedSlackSection = page.getByRole('region', {
      name: 'Slack',
    });

    await expect(
      reloadedSlackSection.getByText('Configured channel: #e2e-notifications'),
    ).toBeVisible();

    await expect(reloadedSlackSection.getByLabel('Incoming webhook URL')).toHaveValue('');

    await expect(reloadedSlackSection.getByLabel('Enable Slack notifications')).toBeChecked();

    await expect(reloadedSlackSection.getByText('Connection not tested')).toBeVisible();
  });

  test('allows Slack notifications to be disabled without removing the integration', async ({
    page,
  }) => {
    await openIntegrationsConfig(page);

    await saveSlackConfiguration(page);

    const slackSection = page.getByRole('region', { name: 'Slack' });

    await slackSection.getByLabel('Enable Slack notifications').uncheck();

    await slackSection.getByRole('button', { name: 'Save Slack settings' }).click();

    await expect(page.getByText('Slack integration settings saved.')).toBeVisible();

    await page.reload();

    const reloadedSlackSection = page.getByRole('region', {
      name: 'Slack',
    });

    await expect(reloadedSlackSection.getByLabel('Enable Slack notifications')).not.toBeChecked();

    await expect(
      reloadedSlackSection.getByText('Configured channel: #e2e-notifications'),
    ).toBeVisible();

    await expect(reloadedSlackSection.getByLabel('Incoming webhook URL')).toHaveValue('');
  });

  test('allows the admin to remove the Slack integration', async ({ page }) => {
    await openIntegrationsConfig(page);

    await saveSlackConfiguration(page);

    const slackSection = page.getByRole('region', { name: 'Slack' });

    page.on('dialog', (dialog) => dialog.accept());

    await slackSection.getByRole('button', { name: 'Remove integration' }).click();

    await expect(page.getByText('Slack integration removed.')).toBeVisible();

    await expect(slackSection.getByRole('button', { name: 'Remove integration' })).toBeHidden();

    await expect(slackSection.getByText('Not connected')).toBeVisible();
  });
});
