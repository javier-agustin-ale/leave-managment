import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  LeaveRequestApprovedEvent,
  LeaveRequestCreatedEvent,
  LeaveRequestRejectedEvent,
} from '../leave-requests/events/leave-request-events.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { NotificationProvider } from './interfaces/notification-provider.interface.js';
import { NotificationOrchestrator } from './notification-orchestrator.service.js';
import type {
  CreateNotificationAttempt,
  NotificationHistoryService,
} from './notification-history.service.js';
import { NotificationsService } from './notifications.service.js';
import { SlackIntegrationConfigurationService } from './slack-integration-configuration.service.js';
import { LeaveRequestEmailTemplates } from './templates/leave-request-email.templates.js';
import { LeaveRequestSlackTemplates } from './templates/leave-request-slack.templates.js';

describe('NotificationOrchestrator', () => {
  const companyId = 'company-id';
  const requestId = 'request-id';
  const findRequest = vi.fn();
  const findUser = vi.fn();
  const findSettings = vi.fn();
  const isSlackEnabled = vi.fn();
  const emailSend = vi.fn();
  const slackSend = vi.fn();
  const createAttempt = vi.fn();
  const claimDue = vi.fn();
  const markSent = vi.fn();
  const markFailed = vi.fn();
  const deliveriesById = new Map<string, CreateNotificationAttempt>();
  const claimedDeliveryIds = new Set<string>();
  let orchestrator: NotificationOrchestrator;
  let warning: ReturnType<typeof vi.spyOn>;

  const request = {
    id: requestId,
    companyId,
    type: 'VACATION',
    startDate: new Date('2026-07-01T00:00:00.000Z'),
    endDate: new Date('2026-07-03T00:00:00.000Z'),
    workingDays: 3,
    reason: 'Family trip',
    reviewer: { fullName: 'Team Leader' },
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
    findUser.mockImplementation(async ({ where }: { where: { id: string } }) =>
      where.id === 'leader-id'
        ? {
            id: 'leader-id',
            email: 'leader@example.com',
            fullName: 'Team Leader',
            isActive: true,
            notificationPreferences: null,
          }
        : {
            id: 'employee-id',
            email: 'employee@example.com',
            fullName: 'Time Off Employee',
            isActive: true,
            notificationPreferences: null,
          },
    );
    findSettings.mockResolvedValue({
      emailEnabled: true,
    });
    isSlackEnabled.mockResolvedValue(true);
    emailSend.mockResolvedValue({ success: true });
    slackSend.mockResolvedValue({ success: true });
    deliveriesById.clear();
    claimedDeliveryIds.clear();
    createAttempt.mockImplementation(
      async (attempt: CreateNotificationAttempt) => {
        const key = [
          attempt.companyId,
          attempt.leaveRequestId,
          attempt.recipientUserId,
          attempt.channel,
          attempt.eventType,
        ].join(':');
        const id = `delivery-${key}`;
        deliveriesById.set(id, attempt);
        return { id };
      },
    );
    claimDue.mockImplementation(async (id?: string) => {
      if (!id || claimedDeliveryIds.has(id)) {
        return [];
      }
      const delivery = deliveriesById.get(id);
      if (!delivery) {
        return [];
      }
      claimedDeliveryIds.add(id);
      return [{ ...delivery, id, attemptCount: 1, lockedAt: new Date() }];
    });
    markSent.mockResolvedValue(undefined);
    markFailed.mockResolvedValue(undefined);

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
        createAttempt,
        claimDue,
        markSent,
        markFailed,
      } as unknown as NotificationHistoryService,
      {
        isEnabledForDelivery: isSlackEnabled,
      } as unknown as SlackIntegrationConfigurationService,
      new LeaveRequestSlackTemplates(
        new ConfigService({ FRONTEND_ORIGIN: 'https://timeoff.example.test' }),
      ),
      new LeaveRequestEmailTemplates(
        new ConfigService({ FRONTEND_ORIGIN: 'https://timeoff.example.test' }),
      ),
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
      expect.objectContaining({
        recipient: 'leader@example.com',
        subject: 'New leave request',
        text: expect.stringContaining('Employee: Time Off Employee'),
        html: expect.stringContaining('Review request'),
      }),
    );
    expect(slackSend).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId,
        recipient: 'leader@example.com',
        subject: 'New leave request',
        text: expect.stringContaining('Employee comment: Family trip'),
        links: [
          {
            label: 'View request in TimeOff',
            url: `https://timeoff.example.test/team-approvals?requestId=${requestId}`,
          },
        ],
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
        expect.objectContaining({
          recipient: 'employee@example.com',
          subject: `Your leave request was ${status}`,
          html: expect.stringContaining(`Decision</th>`),
        }),
      );
      expect(slackSend).toHaveBeenCalledWith(
        expect.objectContaining({
          companyId,
          recipient: 'employee@example.com',
          subject: `Leave request ${status}`,
          text: expect.stringContaining('Team Leader: Team Leader'),
        }),
      );
      expect(findUser).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'employee-id',
            companyId,
            isActive: true,
          },
        }),
      );
    },
  );

  it('only sends channels enabled for both the company and recipient', async () => {
    findSettings.mockResolvedValue({
      emailEnabled: false,
    });
    isSlackEnabled.mockResolvedValue(true);
    findRequest.mockResolvedValue({
      ...request,
      user: {
        ...request.user,
        notificationPreferences: { emailEnabled: true },
      },
    });

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(emailSend).not.toHaveBeenCalled();
    expect(slackSend).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId,
        recipient: 'employee@example.com',
      }),
    );
  });

  it('honors the recipient email preference without suppressing shared-channel Slack', async () => {
    findRequest.mockResolvedValue({
      ...request,
      user: {
        ...request.user,
        notificationPreferences: { emailEnabled: false },
      },
    });

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(emailSend).not.toHaveBeenCalled();
    expect(slackSend).toHaveBeenCalledWith(
      expect.objectContaining({ companyId }),
    );
    expect(isSlackEnabled).toHaveBeenCalledExactlyOnceWith(companyId);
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
    emailSend.mockResolvedValue({
      success: false,
      code: 'transport_error',
    });

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(slackSend).toHaveBeenCalled();
    expect(warning).toHaveBeenCalled();
    expect(warning.mock.calls.flat().join(' ')).not.toContain('secret');
    expect(markFailed).toHaveBeenCalledWith(
      expect.objectContaining({ id: expect.stringContaining(':email:') }),
      'transport_error',
    );
  });

  it('records each delivery and updates successful attempts to SENT', async () => {
    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(createAttempt).toHaveBeenCalledTimes(2);
    expect(createAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId,
        leaveRequestId: requestId,
        recipientUserId: 'employee-id',
        channel: 'email',
        eventType: 'LEAVE_REQUEST_APPROVED',
      }),
    );
    expect(markSent).toHaveBeenCalledTimes(2);
    expect(markSent).toHaveBeenCalledWith(
      expect.objectContaining({ id: expect.stringContaining(':email:') }),
    );
    expect(markFailed).not.toHaveBeenCalled();
  });

  it('stores only an allowlisted failure code and sanitizes thrown provider errors', async () => {
    emailSend.mockRejectedValue(new Error('api_key=secret'));

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(markFailed).toHaveBeenCalledWith(
      expect.objectContaining({ id: expect.stringContaining(':email:') }),
      'transport_error',
    );
    expect(markFailed.mock.calls.flat().join(' ')).not.toContain('secret');
    expect(slackSend).toHaveBeenCalled();
  });

  it('continues email delivery when Slack configuration cannot be decrypted', async () => {
    isSlackEnabled.mockRejectedValue(new Error('incoming_webhook_url=secret'));

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(emailSend).toHaveBeenCalled();
    expect(warning).toHaveBeenCalled();
    expect(warning.mock.calls.flat().join(' ')).not.toContain('secret');
  });

  it('continues email delivery when Slack fails and omits provider errors from logs', async () => {
    slackSend.mockResolvedValue({ success: false, code: 'http_error' });

    await orchestrator.handleRequestApproved(
      new LeaveRequestApprovedEvent(companyId, requestId),
    );

    expect(emailSend).toHaveBeenCalled();
    expect(warning).toHaveBeenCalled();
    expect(warning.mock.calls.flat().join(' ')).not.toContain('secret');
  });

  it('does not send duplicate notifications when the same event is processed again', async () => {
    const event = new LeaveRequestApprovedEvent(companyId, requestId);
    await orchestrator.handleRequestApproved(event);
    await orchestrator.handleRequestApproved(event);

    expect(emailSend).toHaveBeenCalledTimes(1);
    expect(slackSend).toHaveBeenCalledTimes(1);
    expect(createAttempt).toHaveBeenCalledTimes(4);
    expect(claimDue).toHaveBeenCalledTimes(4);
  });
});
