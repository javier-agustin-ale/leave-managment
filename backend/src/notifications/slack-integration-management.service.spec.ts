import { SlackConnectionStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationsService } from './notifications.service.js';
import { SlackIntegrationConfigurationService } from './slack-integration-configuration.service.js';
import { SlackIntegrationManagementService } from './slack-integration-management.service.js';

describe('SlackIntegrationManagementService', () => {
  const companyId = 'company-id';
  const getCompanyConfiguration = vi.fn();
  const configureCompany = vi.fn();
  const removeCompanyConfiguration = vi.fn();
  const updateConnectionStatus = vi.fn();
  const testProviderConnection = vi.fn();
  const testPasswordResetProviderConnection = vi.fn();
  let service: SlackIntegrationManagementService;

  beforeEach(() => {
    vi.clearAllMocks();
    getCompanyConfiguration.mockResolvedValue({ companyId, enabled: false });
    configureCompany.mockResolvedValue({ companyId, enabled: false });
    removeCompanyConfiguration.mockResolvedValue(undefined);
    updateConnectionStatus.mockResolvedValue(undefined);
    testProviderConnection.mockResolvedValue({ success: true });
    testPasswordResetProviderConnection.mockResolvedValue({ success: true });
    service = new SlackIntegrationManagementService(
      {
        getCompanyConfiguration,
        configureCompany,
        removeCompanyConfiguration,
        updateConnectionStatus,
      } as unknown as SlackIntegrationConfigurationService,
      {
        testConnection: testProviderConnection,
      } as unknown as NotificationsService,
      {
        testPasswordResetConnection: testPasswordResetProviderConnection,
      } as never,
    );
  });

  it('delegates configuration operations using the supplied tenant context', async () => {
    const input = { enabled: false };

    await service.getCompanyConfiguration(companyId);
    await service.configureCompany(companyId, input);
    await service.removeCompanyConfiguration(companyId);

    expect(getCompanyConfiguration).toHaveBeenCalledExactlyOnceWith(companyId);
    expect(configureCompany).toHaveBeenCalledExactlyOnceWith(companyId, input);
    expect(removeCompanyConfiguration).toHaveBeenCalledExactlyOnceWith(
      companyId,
    );
  });

  it('marks a successful test connection as connected', async () => {
    await expect(service.testConnection(companyId)).resolves.toEqual({
      success: true,
    });

    expect(testProviderConnection).toHaveBeenCalledExactlyOnceWith(
      'slack',
      companyId,
    );
    expect(updateConnectionStatus).toHaveBeenCalledExactlyOnceWith(
      companyId,
      SlackConnectionStatus.CONNECTED,
    );
  });

  it('marks a failed test connection without exposing provider details', async () => {
    testProviderConnection.mockResolvedValue({
      success: false,
      code: 'http_error',
    });

    await expect(service.testConnection(companyId)).resolves.toEqual({
      success: false,
      code: 'http_error',
    });
    expect(updateConnectionStatus).toHaveBeenCalledExactlyOnceWith(
      companyId,
      SlackConnectionStatus.FAILED,
    );
  });

  it('does not alter connection status when no webhook is configured', async () => {
    testProviderConnection.mockResolvedValue({
      success: false,
      code: 'not_configured',
    });

    await expect(service.testConnection(companyId)).resolves.toEqual({
      success: false,
      code: 'not_configured',
    });
    expect(updateConnectionStatus).not.toHaveBeenCalled();
  });

  it('tests the separate password reset Slack webhook', async () => {
    await expect(
      service.testPasswordResetConnection(companyId),
    ).resolves.toEqual({ success: true });

    expect(testPasswordResetProviderConnection).toHaveBeenCalledExactlyOnceWith(
      companyId,
    );
  });
});
