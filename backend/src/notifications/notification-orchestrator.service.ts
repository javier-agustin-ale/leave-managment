import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  Role,
  type LeaveType,
  type NotificationEventType,
} from '@prisma/client';
import {
  LeaveRequestApprovedEvent,
  LeaveRequestCreatedEvent,
  LeaveRequestRejectedEvent,
  type LeaveRequestEvent,
} from '../leave-requests/events/leave-request-events.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SlackIntegrationConfigurationService } from './slack-integration-configuration.service.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationHistoryService } from './notification-history.service.js';
import { LeaveRequestEmailTemplates } from './templates/leave-request-email.templates.js';
import { LeaveRequestSlackTemplates } from './templates/leave-request-slack.templates.js';
import type {
  NotificationChannel,
  NotificationDeliveryResult,
  NotificationMessage,
} from './notifications.types.js';

type RequestNotificationRecipient = {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  notificationPreferences: {
    emailEnabled: boolean;
  } | null;
};

type RequestNotificationDetails = {
  id: string;
  companyId: string;
  type: LeaveType;
  startDate: Date;
  endDate: Date;
  workingDays: number;
  reason: string | null;
  reviewer: { fullName: string } | null;
  user: RequestNotificationRecipient & { teamLeaderId: string | null };
};

type NotificationStatus = 'created' | 'approved' | 'rejected';

@Injectable()
export class NotificationOrchestrator {
  private readonly logger = new Logger(NotificationOrchestrator.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly history: NotificationHistoryService,
    private readonly slackIntegrations: SlackIntegrationConfigurationService,
    private readonly slackTemplates: LeaveRequestSlackTemplates,
    private readonly emailTemplates: LeaveRequestEmailTemplates,
  ) {}

  @OnEvent(LeaveRequestCreatedEvent.eventName)
  async handleRequestCreated(event: LeaveRequestCreatedEvent): Promise<void> {
    const request = await this.getRequest(event);
    if (!request) {
      this.logMissingRequest(event);
      return;
    }

    if (!request.user.teamLeaderId) {
      this.logMissingRecipient(event);
      return;
    }

    const recipient = await this.prisma.user.findFirst({
      where: {
        id: request.user.teamLeaderId,
        companyId: event.companyId,
        role: Role.TEAM_LEADER,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        notificationPreferences: {
          select: { emailEnabled: true },
        },
      },
    });

    if (!recipient) {
      this.logMissingRecipient(event);
      return;
    }

    await this.dispatch(
      event,
      request,
      recipient,
      'created',
      recipient.fullName,
    );
  }

  @OnEvent(LeaveRequestApprovedEvent.eventName)
  async handleRequestApproved(event: LeaveRequestApprovedEvent): Promise<void> {
    await this.handleDecision(event, 'approved');
  }

  @OnEvent(LeaveRequestRejectedEvent.eventName)
  async handleRequestRejected(event: LeaveRequestRejectedEvent): Promise<void> {
    await this.handleDecision(event, 'rejected');
  }

  private async handleDecision(
    event: LeaveRequestEvent,
    status: 'approved' | 'rejected',
  ): Promise<void> {
    const request = await this.getRequest(event);
    if (!request) {
      this.logMissingRequest(event);
      return;
    }
    if (!request.user.isActive) {
      this.logMissingRecipient(event);
      return;
    }
    if (!request.reviewer) {
      this.logMissingDecisionMaker(event);
      return;
    }

    await this.dispatch(
      event,
      request,
      request.user,
      status,
      request.reviewer.fullName,
    );
  }

  private getRequest(
    event: LeaveRequestEvent,
  ): Promise<RequestNotificationDetails | null> {
    return this.prisma.leaveRequest.findFirst({
      where: { id: event.leaveRequestId, companyId: event.companyId },
      select: {
        id: true,
        companyId: true,
        type: true,
        startDate: true,
        endDate: true,
        workingDays: true,
        reason: true,
        reviewer: { select: { fullName: true } },
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            isActive: true,
            teamLeaderId: true,
            notificationPreferences: {
              select: { emailEnabled: true },
            },
          },
        },
      },
    });
  }

  private async dispatch(
    event: LeaveRequestEvent,
    request: RequestNotificationDetails,
    recipient: RequestNotificationRecipient,
    status: NotificationStatus,
    teamLeaderName: string,
  ): Promise<void> {
    const preferences = recipient.notificationPreferences;
    const [settings, slackEnabled] = await Promise.all([
      this.prisma.companyNotificationSettings.findUnique({
        where: { companyId: event.companyId },
        select: { emailEnabled: true },
      }),
      this.isSlackIntegrationEnabled(event),
    ]);

    const messageContentByChannel = this.createMessages(
      request,
      status,
      teamLeaderName,
    );
    const deliveries: Array<{
      channel: NotificationChannel;
      recipient: string;
    }> = [];

    if (settings?.emailEnabled && (preferences?.emailEnabled ?? true)) {
      deliveries.push({ channel: 'email', recipient: recipient.email });
    }

    if (slackEnabled) {
      deliveries.push({ channel: 'slack', recipient: recipient.email });
    }

    await Promise.all(
      deliveries.map(async ({ channel, recipient: destination }) => {
        const message: NotificationMessage = {
          companyId: event.companyId,
          recipient: destination,
          ...messageContentByChannel[channel],
        };

        const attempt = await this.history.createAttempt({
          companyId: event.companyId,
          leaveRequestId: request.id,
          recipientUserId: recipient.id,
          channel,
          eventType: this.getEventType(status),
        });

        let result: NotificationDeliveryResult;
        try {
          result = await this.notifications.send(channel, message);
        } catch {
          await this.history.markFailed(attempt.id, 'transport_error');
          this.logDeliveryFailure(channel, event, request.id);
          return;
        }

        if (result.success) {
          await this.history.markSent(attempt.id);
        } else {
          await this.history.markFailed(attempt.id, result.code);
          this.logDeliveryFailure(channel, event, request.id);
        }
      }),
    );
  }

  private getEventType(status: NotificationStatus): NotificationEventType {
    switch (status) {
      case 'created':
        return 'LEAVE_REQUEST_CREATED';
      case 'approved':
        return 'LEAVE_REQUEST_APPROVED';
      case 'rejected':
        return 'LEAVE_REQUEST_REJECTED';
    }
  }

  private createMessages(
    request: RequestNotificationDetails,
    status: NotificationStatus,
    teamLeaderName: string,
  ): Record<
    NotificationChannel,
    Pick<NotificationMessage, 'subject' | 'text' | 'html' | 'links'>
  > {
    const details = {
      employeeName: request.user.fullName,
      leaveType: request.type,
      startDate: request.startDate,
      endDate: request.endDate,
    };
    const emailDetails = {
      requestId: request.id,
      leaveType: request.type,
      startDate: request.startDate,
      endDate: request.endDate,
    };
    if (status === 'created') {
      return {
        email: this.emailTemplates.leaveRequestCreated({
          ...emailDetails,
          employeeName: request.user.fullName,
          workingDays: request.workingDays,
          employeeComment: request.reason,
        }),
        slack: this.slackTemplates.leaveRequestCreated({
          ...details,
          requestId: request.id,
          workingDays: request.workingDays,
          employeeComment: request.reason,
          teamLeaderName,
        }),
      };
    }

    const decisionDetails = { ...details, teamLeaderName };
    return {
      email:
        status === 'approved'
          ? this.emailTemplates.leaveRequestApproved({
              ...emailDetails,
              teamLeaderName,
            })
          : this.emailTemplates.leaveRequestRejected({
              ...emailDetails,
              teamLeaderName,
            }),
      slack:
        status === 'approved'
          ? this.slackTemplates.leaveRequestApproved(decisionDetails)
          : this.slackTemplates.leaveRequestRejected(decisionDetails),
    };
  }

  private async isSlackIntegrationEnabled(
    event: LeaveRequestEvent,
  ): Promise<boolean> {
    try {
      return await this.slackIntegrations.isEnabledForDelivery(event.companyId);
    } catch {
      this.logger.warn(
        `Unable to load Slack notification configuration for company ${event.companyId}, leave request ${event.leaveRequestId}`,
      );
      return false;
    }
  }

  private logDeliveryFailure(
    channel: NotificationChannel,
    event: LeaveRequestEvent,
    requestId: string,
  ): void {
    this.logger.warn(
      `Failed to deliver ${channel} notification for company ${event.companyId}, leave request ${requestId}`,
    );
  }

  private logMissingRequest(event: LeaveRequestEvent): void {
    this.logger.warn(
      `Skipping notification: leave request ${event.leaveRequestId} was not found in company ${event.companyId}`,
    );
  }

  private logMissingRecipient(event: LeaveRequestEvent): void {
    this.logger.warn(
      `Skipping notification: no active recipient for leave request ${event.leaveRequestId} in company ${event.companyId}`,
    );
  }

  private logMissingDecisionMaker(event: LeaveRequestEvent): void {
    this.logger.warn(
      `Skipping notification: no decision-maker for leave request ${event.leaveRequestId} in company ${event.companyId}`,
    );
  }
}
