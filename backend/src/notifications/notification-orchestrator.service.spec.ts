import { Logger } from '@nestjs/common';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  LeaveRequestApprovedEvent,
  LeaveRequestCreatedEvent,
  LeaveRequestRejectedEvent,
} from '../leave-requests/events/leave-request-events.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { NotificationProvider } from './interfaces/notification-provider.interface.js';
import { NotificationOrchestrator } from './notification-orchestrator.service.js';
import { NotificationsService } from './notifications.service.js';
import { SlackIntegrationConfigurationService } from './slack-integration-configuration.service.js';

describe('NotificationOrchestrator', () => {
  const companyId = 'company-id';
  const requestId = 'request-id';
  const findRequest = vi.fn();
  const findUser = vi.fn();
  const findSettings = vi.fn();
  const getSlackWebhookUrl = vi.fn();
  const emailSend = vi.fn();
  const slackSend = vi.fn();
  let orchestrator: NotificationOrchestrator;
  let warning: ReturnType<typeof vi.spyOn>;

  const request = {
    id: requestId,
    companyId,
    type: 'VACATION',
    startDate: new Date('2026-07-01T00:00:00.000Z'),
    endDate: new Date('2026-07-03T00:00:00.000Z'),
    user: {
      id: 'employee-id',
      email: 'employee@example.com',
      fullName: 'Time Off Employee',
      isActive: true,
      teamLeaderId: 'leader-id',
      notificationPreferences: null,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    warning = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    findRequest.mockResolvedValue(request);
    findUser.mockResolvedValue({
      id: 'leader-id',
      email: 'leader@example.com',
      fullName: 'Team Leader',
      isActive: true,
      notificationPreferences: null,
    });
    findSettings.mockResolvedValue({
      emailEnabled: true,
    });
    getSlackWebhookUrl.mockResolvedValue(
      'https://hooks.slack.com/services/T000/B000/example-secret',
    );
    emailSend.mockResolvedValue(undefined);
    slackSend.mockResolvedValue(undefined);

    const emailProvider: NotificationProvider = {
      channel: 'email',
      send: emailSend,
    };
    const slackProvider: NotificationProvider = {
      channel: 'slack',
      send: slackSend,
    };
    orchestrator = new NotificationOrchestrator(
      {
        leaveRequest: { findFirst: findRequest },
        user: { findFirst: findUser },
        companyNotificationSettings: { findUnique: findSettings },
      } as unknown as PrismaService,
      new NotificationsService([emailProvider, slackProvider]),
      {
        getWebhookUrlForDelivery: getSlackWebhookUrl,
      } as unknown as SlackIntegrationConfigurationService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends a new request to its active Team Leader using enabled company channels', async () => {
    await orchestrator.handleRequestCreated(
      new LeaveRequestCreatedEvent(companyId, requestId),
    );

    expect(findRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: requestId, companyId },
      }),
    );
    expect(findUser).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'leader-id',
          companyId,
          role: 'TEAM_LEADER',
          isActive: true,
        },
      }),
    );
    expect(emailSend).toHaveBeenCalledWith(
      expect.objectContaining({ recipient: 'leader@example.com' }),
    );
    expect(slackSend).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: 'https://hooks.slack.com/services/T000/B000/example-secret',
      }),
    );
  });

  it.each([
    ['approval', 'approved'],
    ['rejection', 'rejected'],
  ] as const)(
    'sends a request %s update to the employee',
    async (_description, status) => {
      if (status === 'approved') {
        await orchestrator.handleRequestApproved(
          new LeaveRequestApprovedEvent(companyId, requestId),
        );
      } else {
        await orchestrator.handleRequestRejected(
          new LeaveRequestRejectedEvent(companyId, requestId),
        );
      }

      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({ recipient: 'employee@example.com' }),
      );
      expect(slackSend).toHaveBeenCalledWith(
        expect.objectContaining({
          recipient:
            'https://hooks.slack.com/services/T000/B000/example-secret',
        }),
      );
      expect(findUser).not.toHaveBeenCalled();
    },
  );

  it('only sends channels enabled for both the company and recipient', async () => {
    findSettings.mockResolvedValue({
      emailEnabled: false,
    });
    getSlackWebhookUrl.mockResolvedValue(
      'https://hooks.slack.com/services/T000/B000/example-secret',
    );
    findRequest.mockResolvedValue({
      ...request,
      user: {
        ...request.user,
        notificationPreferences: { emailEnabled: true, slackEnabled: true },
      },
    });

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(emailSend).not.toHaveBeenCalled();
    expect(slackSend).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: 'https://hooks.slack.com/services/T000/B000/example-secret',
      }),
    );
  });

  it('does not send through channels disabled by the recipient', async () => {
    findRequest.mockResolvedValue({
      ...request,
      user: {
        ...request.user,
        notificationPreferences: { emailEnabled: false, slackEnabled: false },
      },
    });

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(emailSend).not.toHaveBeenCalled();
    expect(slackSend).not.toHaveBeenCalled();
    expect(getSlackWebhookUrl).not.toHaveBeenCalled();
  });

  it('skips delivery when a new request has no active Team Leader recipient', async () => {
    findUser.mockResolvedValue(null);

    await orchestrator.handleRequestCreated(
      new LeaveRequestCreatedEvent(companyId, requestId),
    );

    expect(emailSend).not.toHaveBeenCalled();
    expect(slackSend).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalled();
  });

  it('continues Slack delivery when email fails and omits provider errors from logs', async () => {
    emailSend.mockRejectedValue(new Error('access_token=secret'));

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(slackSend).toHaveBeenCalled();
    expect(warning).toHaveBeenCalled();
    expect(warning.mock.calls.flat().join(' ')).not.toContain('secret');
  });

  it('continues email delivery when Slack configuration cannot be decrypted', async () => {
    getSlackWebhookUrl.mockRejectedValue(
      new Error('incoming_webhook_url=secret'),
    );

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(emailSend).toHaveBeenCalled();
    expect(warning).toHaveBeenCalled();
    expect(warning.mock.calls.flat().join(' ')).not.toContain('secret');
  });

  it('continues email delivery when Slack fails and omits provider errors from logs', async () => {
    slackSend.mockRejectedValue(new Error('access_token=secret'));

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(emailSend).toHaveBeenCalled();
    expect(warning).toHaveBeenCalled();
    expect(warning.mock.calls.flat().join(' ')).not.toContain('secret');
  });
});
